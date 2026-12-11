import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Piper — нейронний синтез мовлення, що працює офлайн просто на комп'ютері з сервером. Безкоштовно,
 * без інтернету й без лімітів. Встановлення: `pnpm tts:piper` (завантажує програму й український голос
 * у DATA_DIR/piper). Голос «ukrainian_tts» має трьох дикторів: Лада, Микита, Тетяна.
 */

const NAMES: Record<string, string> = { lada: "Лада", mykyta: "Микита", tetiana: "Тетяна", oleksa: "Олекса" };

export interface PiperVoice {
  id: string;
  name: string;
  model: string;
  speaker: number | null;
  sampleRate: number;
}

export function piperDir(dataDir: string) {
  return process.env.PIPER_DIR ?? path.join(dataDir, "piper");
}

export function piperBin(dir: string) {
  if (process.env.PIPER_BIN) return process.env.PIPER_BIN;
  return path.join(dir, "piper", process.platform === "win32" ? "piper.exe" : "piper");
}

/** Голоси з теки voices: кожен диктор багатоголосої моделі — окремий голос */
export function piperVoices(dir: string): PiperVoice[] {
  const vdir = path.join(dir, "voices");
  if (!fs.existsSync(piperBin(dir)) || !fs.existsSync(vdir)) return [];
  const out: PiperVoice[] = [];
  for (const f of fs.readdirSync(vdir).filter((f) => f.endsWith(".onnx")).sort()) {
    const model = path.join(vdir, f);
    let cfg: { audio?: { sample_rate?: number }; speaker_id_map?: Record<string, number> };
    try {
      cfg = JSON.parse(fs.readFileSync(`${model}.json`, "utf8"));
    } catch {
      continue;
    }
    const base = f.replace(/\.onnx$/, "");
    const sampleRate = cfg.audio?.sample_rate ?? 22050;
    const speakers = Object.entries(cfg.speaker_id_map ?? {});
    if (speakers.length > 1)
      for (const [name, sid] of speakers) out.push({ id: `${base}:${sid}`, name: NAMES[name] ?? name, model, speaker: sid, sampleRate });
    else {
      const short = base.split("-")[1] ?? base;
      out.push({ id: base, name: NAMES[short] ?? short, model, speaker: null, sampleRate });
    }
  }
  return out;
}

/** WAV-заголовок для 16-бітного моно PCM */
export function wav(pcm: Buffer, sampleRate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export function piperSpeak(dir: string, voice: PiperVoice, text: string, rate = 1, timeoutMs = 20_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = ["--model", voice.model, "--output_raw", "--quiet", "--length_scale", (1 / Math.max(0.5, rate)).toFixed(3)];
    if (voice.speaker !== null) args.push("--speaker", String(voice.speaker));
    const bin = piperBin(dir);
    const proc = spawn(bin, args, { cwd: path.dirname(bin), stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let err = "";
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error("piper: таймаут"));
    }, timeoutMs);
    proc.stdout.on("data", (d: Buffer) => out.push(d));
    proc.stderr.on("data", (d: Buffer) => (err += d.toString()));
    proc.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      const pcm = Buffer.concat(out);
      if (code !== 0 || !pcm.length) return reject(new Error(`piper: код ${code} ${err.slice(-300)}`));
      resolve(wav(pcm, voice.sampleRate));
    });
    // Один рядок — одна репліка
    proc.stdin.end(text.replace(/\s*\n\s*/g, " ") + "\n");
  });
}
