/**
 * Фото для «Де це?». Три джерела: вбудовані (assets/where/img), додані в адмінці (DATA_DIR/where)
 * і зняті гравцями просто під час гри (лише в пам'яті, зникають разом із партією).
 * На екран іде випадковий ключ, а не ім'я файлу: за адресою картинки відповідь не вгадати.
 */
import { randomBytes, createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { WHERE_PHOTO_ID } from "@vechirka/shared";
import { WHERE_DIR } from "./geo.ts";

type Source = { file: string } | { bytes: Buffer };
const shown = new Map<string, Source>();

/** Адреса картинки на час гри */
export function showPhoto(src: Source): string {
  const key = randomBytes(12).toString("hex");
  shown.set(key, src);
  return `/where/img/${key}`;
}
export const hidePhoto = (url: string) => void shown.delete(url.split("/").pop()!);

export const isJpeg = (b: Buffer) => b.length > 200 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** JPEG без метаданих: координати зйомки, модель телефона й коментарі (APP1–APP15, COM) викидаємо */
export function stripJpeg(b: Buffer): Buffer | null {
  if (!isJpeg(b)) return null;
  const keep: Buffer[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    // Початок зображення: далі — самі дані
    if (m === 0xda) return Buffer.concat([...keep, b.subarray(i)]);
    const len = b.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > b.length) return null;
    if (!((m >= 0xe1 && m <= 0xef) || m === 0xfe)) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return null;
}

export const bundledPhoto = (id: string) => path.join(WHERE_DIR, "img", `${id}.webp`);

let credits: Record<string, { author: string; license: string; url: string }> | null = null;
export function photoCredit(id: string): string {
  credits ??= JSON.parse(fs.readFileSync(path.join(WHERE_DIR, "credits.json"), "utf8")) as NonNullable<typeof credits>;
  const c = credits[id];
  return c ? `Фото: ${c.author} · ${c.license} · Wikimedia Commons` : "";
}

// ---------- Адмінка ----------

const dataDir = () => path.join(process.env.DATA_DIR ?? path.resolve(import.meta.dirname, "../../../data"), "where");
export const adminPhoto = (id: string) => path.join(dataDir(), `${id}.jpg`);
export const hasAdminPhoto = (id: unknown): id is string => typeof id === "string" && WHERE_PHOTO_ID.test(id) && fs.existsSync(adminPhoto(id));

export function saveAdminPhoto(raw: Buffer): string | null {
  const clean = stripJpeg(raw);
  if (!clean) return null;
  const id = createHash("sha256").update(clean).digest("hex").slice(0, 24);
  fs.mkdirSync(dataDir(), { recursive: true });
  if (!fs.existsSync(adminPhoto(id))) fs.writeFileSync(adminPhoto(id), clean);
  return id;
}

/** Прибирає файли, на які вже ніщо в адмінці не посилається (щойно завантажені не чіпаємо: форму ще заповнюють) */
export function pruneAdminPhotos(used: Set<string>, now = Date.now()) {
  if (!fs.existsSync(dataDir())) return;
  for (const f of fs.readdirSync(dataDir())) {
    const id = f.replace(/\.jpg$/, "");
    if (!WHERE_PHOTO_ID.test(id) || used.has(id)) continue;
    const file = adminPhoto(id);
    if (now - fs.statSync(file).mtimeMs > 3600_000) fs.rmSync(file, { force: true });
  }
}

// ---------- HTTP ----------

const send = (res: Response, src: Source) => {
  res.set("X-Content-Type-Options", "nosniff");
  if ("bytes" in src) return void res.type("image/jpeg").send(src.bytes);
  res.type(src.file.endsWith(".webp") ? "image/webp" : "image/jpeg").sendFile(src.file, { dotfiles: "allow" });
};

export function whereImageRoute(req: Request, res: Response) {
  const src = shown.get(String(req.params.key ?? ""));
  if (!src) return void res.status(404).end();
  res.set({ "Cache-Control": "private, max-age=3600", "Access-Control-Allow-Origin": "*" });
  send(res, src);
}

export function whereMapRoute(req: Request, res: Response) {
  const name = String(req.params.name ?? "");
  if (name !== "world" && name !== "ukraine") return void res.status(404).end();
  res.set({ "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" });
  res.type("application/json").sendFile(path.join(WHERE_DIR, `${name}.json`), { dotfiles: "allow" });
}

export function adminPhotoRoute(req: Request, res: Response) {
  const id = String(req.params.id ?? "");
  if (!hasAdminPhoto(id)) return void res.status(404).end();
  send(res, { file: adminPhoto(id) });
}
