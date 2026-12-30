import { fork, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { wav } from "./piper.ts";

/**
 * Supertonic 3 — нейронний синтез із десятьма голосами, що працює офлайн на комп'ютері з грою, без відеокарти.
 * Встановлення: `pnpm tts:supertonic` (модель і onnxruntime у DATA_DIR/supertonic). Рахує окремий процес
 * (supertonicWorker.mjs): по одній репліці, а ті, що вже нікому не потрібні, викидаємо з черги.
 */

/** Голоси за висотою (медіана основного тону: M5 — 95 Гц … F2 — 219 Гц) */
export const SUPERTONIC_VOICES = [
  { id: "M1", name: "Чоловічий, дзвінкий", gender: "m" },
  { id: "M2", name: "Чоловічий, низький", gender: "m" },
  { id: "M3", name: "Чоловічий, виразний", gender: "m" },
  { id: "M4", name: "Чоловічий, середній", gender: "m" },
  { id: "M5", name: "Чоловічий, бас", gender: "m" },
  { id: "F1", name: "Жіночий, середній", gender: "f" },
  { id: "F2", name: "Жіночий, дзвінкий", gender: "f" },
  { id: "F3", name: "Жіночий, низький", gender: "f" },
  { id: "F4", name: "Жіночий, високий", gender: "f" },
  { id: "F5", name: "Жіночий, глибокий", gender: "f" },
] as const;

const FILES = ["package.json", "onnx/tts.json", "onnx/unicode_indexer.json", ...["duration_predictor", "text_encoder", "vector_estimator", "vocoder"].map((f) => `onnx/${f}.onnx`), ...SUPERTONIC_VOICES.map((v) => `voice_styles/${v.id}.json`)];

export const supertonicDir = (dataDir: string) => process.env.SUPERTONIC_DIR ?? path.join(dataDir, "supertonic");
export const supertonicInstalled = (dir: string) => FILES.every((f) => fs.existsSync(path.join(dir, f)));

export interface SpeakJob {
  text: string;
  voice: string;
  rate: number;
  lang: "uk" | "en";
}

interface Pending extends SpeakJob {
  id: number;
  resolve: (b: Buffer) => void;
  reject: (e: Error) => void;
}

/** Понад стільки секунд роботи на секунду мовлення — комп'ютер заслабкий, хай у «Авто» говорить інший рушій */
const SLOW = 0.6;
const JOB_LIMIT = 15_000;
const START_LIMIT = 40_000;

export class Supertonic {
  /** waiting — ще запускається; failed — не запустився двічі, більше не пробуємо */
  state: "off" | "waiting" | "ready" | "failed" = "off";
  slow = false;
  private child: ChildProcess | null = null;
  private queue: Pending[] = [];
  private now: Pending | null = null;
  private timer: NodeJS.Timeout | undefined;
  private crashes = 0;
  private seq = 0;
  private waiters: (() => void)[] = [];
  private dir: string;
  private worker: string;

  constructor(dir: string, worker = path.join(import.meta.dirname, "supertonicWorker.mjs")) {
    this.dir = dir;
    this.worker = worker;
  }

  start() {
    if (this.child || this.state === "failed") return;
    this.state = "waiting";
    const threads = Math.min(4, Math.max(1, Math.floor(os.availableParallelism() / 2)));
    // execArgv: [] — без завантажувача tsx: він тут зайвий і лише сповільнив би старт
    const child = fork(this.worker, [this.dir, String(threads)], { execArgv: [], serialization: "advanced", stdio: ["ignore", "ignore", "pipe", "ipc"] });
    this.child = child;
    let err = "";
    child.stderr?.on("data", (d: Buffer) => (err = (err + d.toString()).slice(-600)));
    this.timer = setTimeout(() => child.kill(), START_LIMIT);
    child.on("message", (m: { ready?: true; load?: number; id?: number; pcm?: Uint8Array; sampleRate?: number; error?: string }) => {
      if (m.ready) {
        clearTimeout(this.timer);
        this.state = "ready";
        this.slow = (m.load ?? 0) > SLOW;
        console.log(`🗣️ Supertonic готовий: ${(m.load ?? 0).toFixed(2)} с роботи на секунду мовлення${this.slow ? " — повільно, в «Авто» говоритиме інший рушій" : ""}`);
        this.settle();
        return this.next();
      }
      const job = this.now;
      if (!job || m.id !== job.id) return;
      clearTimeout(this.timer);
      this.now = null;
      this.crashes = 0;
      if (m.pcm) job.resolve(wav(Buffer.from(m.pcm), m.sampleRate ?? 44100));
      else job.reject(new Error(`supertonic: ${m.error}`));
      this.next();
    });
    child.on("error", (e) => (err += e.message));
    child.on("close", () => {
      if (this.child !== child) return;
      clearTimeout(this.timer);
      this.child = null;
      this.now?.reject(new Error("supertonic: процес синтезу зупинився"));
      this.now = null;
      this.crashes++;
      if (this.crashes >= 2) {
        this.state = "failed";
        console.warn(`🔇 Supertonic вимкнено: ${err.trim().split("\n").slice(-4).join(" ") || "процес синтезу двічі зупинився"}`);
        for (const j of this.queue.splice(0)) j.reject(new Error("supertonic: не запустився"));
        this.settle();
      } else this.start();
    });
  }

  stop() {
    const c = this.child;
    this.child = null;
    this.state = "off";
    clearTimeout(this.timer);
    for (const j of [...(this.now ? [this.now] : []), ...this.queue.splice(0)]) j.reject(new Error("supertonic: зупинено"));
    this.now = null;
    c?.kill();
  }

  /** Дочекатися, доки стане зрозуміло, чи рушій працює */
  settled(limit: number): Promise<void> {
    if (this.state !== "waiting") return Promise.resolve();
    return new Promise((r) => {
      const t = setTimeout(r, limit);
      this.waiters.push(() => {
        clearTimeout(t);
        r();
      });
    });
  }

  private settle() {
    for (const w of this.waiters.splice(0)) w();
  }

  speak(job: SpeakJob, signal?: AbortSignal): Promise<Buffer> {
    if (this.state === "failed" || this.state === "off") return Promise.reject(new Error("Supertonic не встановлено (pnpm tts:supertonic)"));
    return new Promise((resolve, reject) => {
      const p: Pending = { ...job, id: ++this.seq, resolve, reject };
      signal?.addEventListener("abort", () => {
        const i = this.queue.indexOf(p);
        if (i < 0) return;
        this.queue.splice(i, 1);
        reject(new Error("supertonic: скасовано"));
      });
      this.queue.push(p);
      this.next();
    });
  }

  private next() {
    if (this.now || this.state !== "ready" || !this.child) return;
    const job = this.queue.shift();
    if (!job) return;
    this.now = job;
    this.timer = setTimeout(() => this.child?.kill(), JOB_LIMIT);
    this.child.send({ id: job.id, text: job.text, voice: job.voice, rate: job.rate, lang: job.lang });
  }
}
