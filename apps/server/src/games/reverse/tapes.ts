import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { Router } from "express";
import { REV_MAX_MS, type RevClip } from "@vechirka/shared";
import { wav } from "../../tts/piper.ts";
import { adpcmDecode, fromPcm16, peaks, RATE, toPcm16, type Pcm } from "./dsp.ts";
import { REV_PHRASES, type RevPhrase } from "./phrases.ts";

/**
 * Записи живуть лише в пам'яті й лише до кінця партії. У стані гри — адреса з випадковим ключем,
 * тож ні послухати чуже наперед, ні знайти запис згодом не вийде.
 */
const clips = new Map<string, Buffer>();
const doors = new Map<string, (pcm: Pcm) => void>();
const mics = new Map<string, (ok: boolean) => void>();

export function putClip(x: Pcm): RevClip {
  const key = randomBytes(12).toString("hex");
  clips.set(key, wav(toPcm16(x), RATE));
  return { url: `/reverse/a/${key}`, ms: Math.round((x.length / RATE) * 1000), peaks: peaks(x) };
}
export const dropClip = (url: string) => void clips.delete(url.split("/").pop()!);
export const clipCount = () => clips.size;

/** Відкрити прийом одного запису; повертає ключ для завантаження */
export function openDoor(fn: (pcm: Pcm) => void): string {
  const key = randomBytes(9).toString("hex");
  doors.set(key, fn);
  return key;
}
export const closeDoor = (key: string) => void doors.delete(key);

/** Екран повідомляє, чи має мікрофон (дії в грі надсилають лише телефони) */
export function openStudio(fn: (ok: boolean) => void): string {
  const key = randomBytes(9).toString("hex");
  mics.set(key, fn);
  return key;
}
export const closeStudio = (key: string) => void mics.delete(key);

const LIMIT = Math.ceil(((REV_MAX_MS + 2500) / 1000) * RATE * 2);

export function reverseRouter(): Router {
  const r = Router();
  r.use((_req, res, next) => {
    res.set("Access-Control-Allow-Origin", "*").set("Access-Control-Allow-Headers", "Content-Type");
    next();
  });
  r.options(/.*/, (_req, res) => void res.status(204).end());
  r.get("/a/:key", (req, res) => {
    const b = clips.get(req.params.key);
    if (!b) return void res.status(404).end();
    res.set("Cache-Control", "private, max-age=3600").type("audio/wav").send(b);
  });
  r.post("/mic/:key", (req, res) => {
    mics.get(req.params.key)?.(req.query.ok === "1");
    res.status(204).end();
  });
  r.post("/take/:key", express.raw({ type: "application/octet-stream", limit: LIMIT }), (req, res) => {
    const fn = doors.get(req.params.key);
    if (!fn) return void res.status(410).end();
    doors.delete(req.params.key);
    // Порожнє тіло — мікрофон нічого не почув
    fn(fromPcm16(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)));
    res.status(204).end();
  });
  return r;
}

// ---------- Озвучені фрази ----------

const dir = path.resolve(import.meta.dirname, "../../../assets/reverse");
let pack: { bin: Buffer; index: Record<string, { text: string; at: number; len: number }> } | null = null;

function load() {
  pack ??= { bin: fs.readFileSync(path.join(dir, "phrases.bin")), index: JSON.parse(fs.readFileSync(path.join(dir, "phrases.json"), "utf8")) };
  return pack;
}

export function voiced(p: RevPhrase): Pcm {
  const { bin, index } = load();
  const e = index[p.id];
  return adpcmDecode(bin.subarray(e.at, e.at + e.len));
}
/** Фрази, для яких є озвучка саме цього тексту */
export const voicedPhrases = () => REV_PHRASES.filter((p) => load().index[p.id]?.text === p.text);
