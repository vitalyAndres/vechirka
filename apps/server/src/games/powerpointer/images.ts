/**
 * Картинки для «Паверпоінтера».
 *
 * У грі трапляються лише картинки, які адміністратор відібрав в адмінці: там є пошук
 * у відкритій бібліотеці Openverse (Wikimedia Commons, Flickr, музеї — Creative Commons
 * і суспільне надбання). Відібрані прев'ю сервер зберігає на диск (DATA_DIR/pp-images)
 * і сам віддає за адресою /pp-img/:id — під час гри інтернет не потрібен.
 *
 * Базовий набір — фото в суспільному надбанні / CC0, що лежать у репозиторії (assets/pp-images).
 */
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { PP_IMAGE_ID, ppCredit, type PPImageData, type PPPicture, type PPSearchPage } from "@vechirka/shared";

const api = () => (process.env.PP_IMAGES_API ?? "https://api.openverse.org/v1").replace(/\/+$/, "");
const HEADERS = { "User-Agent": "vechirka-party-game/1.0" };
const BUNDLE_DIR = path.resolve(import.meta.dirname, "../../../assets/pp-images");

/** Тека з відібраними картинками */
export function imageDir() {
  return path.join(process.env.DATA_DIR ?? path.resolve(import.meta.dirname, "../../../data"), "pp-images");
}

const fileOf = (dir: string, id: string) => path.join(dir, `${id}.jpg`);

export function toPicture(d: PPImageData): PPPicture {
  return { type: "photo", id: d.id, title: d.title, credit: ppCredit(d) };
}

/** Вбудовані фото (для базового набору) */
export function bundledImages(): PPImageData[] {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(BUNDLE_DIR, "credits.json"), "utf8")) as Record<string, string | null>[];
    return raw
      .filter((c) => PP_IMAGE_ID.test(String(c.id)) && fs.existsSync(fileOf(BUNDLE_DIR, String(c.id))))
      .map((c) => ({
        id: String(c.id),
        title: String(c.title ?? ""),
        creator: String(c.creator ?? ""),
        license: String(c.license),
        licenseVersion: String(c.license_version ?? ""),
        source: String(c.source ?? ""),
        url: String(c.url ?? ""),
      }));
  } catch {
    return [];
  }
}

/** Чи є файл картинки на сервері */
export function hasImageFile(id: string) {
  return PP_IMAGE_ID.test(id) && (fs.existsSync(fileOf(imageDir(), id)) || fs.existsSync(fileOf(BUNDLE_DIR, id)));
}

/** Віддає картинку для /pp-img/:id */
export function ppImageRoute(req: Request, res: Response) {
  const id = String(req.params.id ?? "");
  if (!PP_IMAGE_ID.test(id)) return void res.status(404).end();
  res.set("Cache-Control", "public, max-age=604800, immutable");
  for (const dir of [imageDir(), BUNDLE_DIR]) {
    const file = fileOf(dir, id);
    if (fs.existsSync(file)) return void res.type("image/jpeg").sendFile(file);
  }
  res.status(404).end();
}

// ---------- Openverse (лише для адмінки) ----------

export class OpenverseError extends Error {}

/** Прев'ю, переглянуті в пошуку: щоб «Додати» не качало їх вдруге */
const PREVIEW_MAX = 300;
const previews = new Map<string, Buffer>();

async function get(url: string, timeout: number) {
  try {
    return await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new OpenverseError("Openverse не відповідає. Перевірте інтернет на сервері");
  }
}

interface RemoteImage {
  id: string;
  title?: string | null;
  creator?: string | null;
  license: string;
  license_version?: string | null;
  source?: string | null;
  foreign_landing_url?: string | null;
  width?: number | null;
  height?: number | null;
  mature?: boolean;
}

/** Пошук картинок; free — лише суспільне надбання й CC0 */
export async function searchOpenverse(q: string, page: number, free: boolean, inLibrary: (id: string) => boolean): Promise<PPSearchPage> {
  const params = new URLSearchParams({ q, page: String(page), page_size: "20", mature: "false" });
  if (free) params.set("license", "cc0,pdm");
  const r = await get(`${api()}/images/?${params}`, 20_000);
  if (r.status === 429) {
    const wait = Number(r.headers.get("retry-after")) || 60;
    throw new OpenverseError(`Openverse просить зачекати: спробуйте за ${wait < 120 ? `${wait} с` : `${Math.ceil(wait / 60)} хв`}`);
  }
  if (r.status === 400) return { results: [], page, pageCount: page - 1, total: 0 };
  if (!r.ok) throw new OpenverseError(`Openverse відповів помилкою ${r.status}. Спробуйте ще раз`);
  const data = (await r.json().catch(() => null)) as { results?: RemoteImage[]; page_count?: number; result_count?: number } | null;
  if (!data) throw new OpenverseError("Openverse повернув незрозумілу відповідь");
  const results = (data.results ?? [])
    .filter((x) => PP_IMAGE_ID.test(x.id) && !x.mature)
    .map((x) => ({
      id: x.id,
      title: (x.title ?? "").slice(0, 200),
      creator: (x.creator ?? "").slice(0, 120),
      license: x.license,
      licenseVersion: x.license_version ?? "",
      source: x.source ?? "",
      url: x.foreign_landing_url ?? "",
      width: x.width ?? null,
      height: x.height ?? null,
      inLibrary: inLibrary(x.id),
    }));
  return { results, page, pageCount: data.page_count ?? page, total: data.result_count ?? results.length };
}

async function fetchThumb(id: string): Promise<Buffer | null> {
  const hit = previews.get(id);
  if (hit) return hit;
  const r = await get(`${api()}/images/${id}/thumb/`, 20_000);
  if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1000 || buf.length > 5_000_000) return null;
  previews.set(id, buf);
  while (previews.size > PREVIEW_MAX) previews.delete(previews.keys().next().value!);
  return buf;
}

/** Прев'ю для сітки пошуку в адмінці (через сервер — так працює й за проксі) */
export async function previewRoute(req: Request, res: Response) {
  const id = String(req.params.id ?? "");
  if (!PP_IMAGE_ID.test(id)) return void res.status(404).end();
  try {
    const local = [imageDir(), BUNDLE_DIR].map((d) => fileOf(d, id)).find((f) => fs.existsSync(f));
    if (local) return void res.type("image/jpeg").sendFile(local);
    const buf = await fetchThumb(id);
    if (!buf) return void res.status(404).end();
    res.set("Cache-Control", "private, max-age=3600").type("image/jpeg").send(buf);
  } catch {
    res.status(502).end();
  }
}

/** Завантажити прев'ю в бібліотеку сервера */
export async function saveImage(id: string): Promise<boolean> {
  if (hasImageFile(id)) return true;
  try {
    const buf = await fetchThumb(id);
    if (!buf) return false;
    fs.mkdirSync(imageDir(), { recursive: true });
    fs.writeFileSync(fileOf(imageDir(), id), buf);
    return true;
  } catch {
    return false;
  }
}

/** Прибрати з диска файли картинок, яких уже немає в жодному наборі */
export function pruneImages(keep: Set<string>) {
  const dir = imageDir();
  if (!fs.existsSync(dir)) return 0;
  let removed = 0;
  for (const f of fs.readdirSync(dir)) {
    const id = f.replace(/\.jpg$/, "");
    if (PP_IMAGE_ID.test(id) && !keep.has(id)) {
      fs.rmSync(path.join(dir, f), { force: true });
      removed++;
    }
  }
  return removed;
}

/** Для тестів */
export function resetImageCaches() {
  previews.clear();
}
