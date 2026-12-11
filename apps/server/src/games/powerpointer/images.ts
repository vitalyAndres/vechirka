/**
 * Картинки для «Паверпоінтера».
 *
 * У грі трапляються лише картинки, які адміністратор відібрав в адмінці: там є пошук
 * у фотобанку Pixabay (ліцензія Pixabay: безкоштовно, без обов'язкового зазначення автора).
 * Pixabay забороняє вставляти картинки прямими посиланнями, тож відібрані фото сервер
 * зберігає на диск (DATA_DIR/pp-images) і сам віддає за адресою /pp-img/:id — під час гри інтернет не потрібен.
 *
 * Базовий набір — фото в суспільному надбанні / CC0 з Openverse, що лежать у репозиторії (assets/pp-images).
 */
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { PP_IMAGE_ID, ppCredit, ppFromPixabay, type PPImageData, type PPPicture, type PPSearchPage } from "@vechirka/shared";

const api = () => (process.env.PIXABAY_API ?? "https://pixabay.com/api").replace(/\/+$/, "");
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

// ---------- Pixabay (лише для адмінки) ----------

export class ImageSearchError extends Error {}

const DAY = 24 * 3600_000;
/** Pixabay просить кешувати відповіді пошуку на добу */
const searches = new Map<string, { at: number; page: Omit<PPSearchPage, "results"> & { results: Omit<PPSearchPage["results"][number], "inLibrary">[] } }>();
/** Адреси картинок зі знайденого: id → адреса 640 px (живе добу) */
const urls = new Map<string, { at: number; url: string }>();
/** Прев'ю, переглянуті в пошуку: щоб «Додати» не качало їх вдруге */
const PREVIEW_MAX = 300;
const previews = new Map<string, Buffer>();

function remember<K, V>(map: Map<K, V>, key: K, value: V, max: number) {
  map.delete(key);
  map.set(key, value);
  while (map.size > max) map.delete(map.keys().next().value!);
}

async function get(url: string, timeout: number) {
  try {
    return await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new ImageSearchError("Pixabay не відповідає. Перевірте інтернет на сервері");
  }
}

interface Hit {
  id: number;
  pageURL?: string;
  tags?: string;
  webformatURL?: string;
  imageWidth?: number;
  imageHeight?: number;
  user?: string;
}

/** Запит до API Pixabay з розбором помилок */
async function pixabay(key: string, params: Record<string, string>): Promise<{ total: number; hits: Hit[] } | null> {
  const qs = new URLSearchParams({ key, ...params });
  const r = await get(`${api()}/?${qs}`, 20_000);
  if (r.status === 429) {
    const wait = Number(r.headers.get("x-ratelimit-reset")) || 60;
    throw new ImageSearchError(`Pixabay просить зачекати: спробуйте за ${wait < 120 ? `${wait} с` : `${Math.ceil(wait / 60)} хв`}`);
  }
  if (r.status === 400) {
    const text = await r.text().catch(() => "");
    if (/key/i.test(text)) throw new ImageSearchError("Ключ Pixabay недійсний. Перевірте його в налаштуваннях пошуку");
    return null; // наприклад, сторінка за межами результатів
  }
  if (!r.ok) throw new ImageSearchError(`Pixabay відповів помилкою ${r.status}. Спробуйте ще раз`);
  const data = (await r.json().catch(() => null)) as { totalHits?: number; hits?: Hit[] } | null;
  if (!data || !Array.isArray(data.hits)) throw new ImageSearchError("Pixabay повернув незрозумілу відповідь");
  return { total: data.totalHits ?? data.hits.length, hits: data.hits };
}

const PER_PAGE = 20;

/** Pixabay не знає української: кирилицю шукаємо через найближчу мову з підтримкою */
const langOf = (q: string) => (/[а-яіїєґё]/i.test(q) ? "ru" : "en");

function toResult(h: Hit) {
  const id = `px-${h.id}`;
  if (h.webformatURL) remember(urls, id, { at: Date.now(), url: h.webformatURL }, 5000);
  return {
    id,
    title: (h.tags ?? "").slice(0, 200),
    creator: (h.user ?? "").slice(0, 120),
    license: "pixabay",
    licenseVersion: "",
    source: "pixabay",
    url: h.pageURL ?? "",
    width: h.imageWidth ?? null,
    height: h.imageHeight ?? null,
  };
}

/** Пошук фото в Pixabay (безпечний пошук увімкнено) */
export async function searchImages(key: string, q: string, page: number, inLibrary: (id: string) => boolean): Promise<PPSearchPage> {
  const lang = langOf(q);
  const cacheKey = `${lang}|${q.toLowerCase()}|${page}`;
  let hit = searches.get(cacheKey);
  if (!hit || Date.now() - hit.at > DAY) {
    const data = await pixabay(key, { q, lang, image_type: "photo", safesearch: "true", page: String(page), per_page: String(PER_PAGE) });
    const results = (data?.hits ?? []).filter((h) => Number.isInteger(h.id) && h.webformatURL).map(toResult);
    const total = data?.total ?? 0;
    hit = { at: Date.now(), page: { results, page, pageCount: data ? Math.ceil(total / PER_PAGE) : page - 1, total } };
    remember(searches, cacheKey, hit, 300);
  }
  return { ...hit.page, results: hit.page.results.map((r) => ({ ...r, inLibrary: inLibrary(r.id) })) };
}

/** Адреса картинки: зі знайденого або окремим запитом за id */
async function urlOf(key: string | null, id: string) {
  const known = urls.get(id);
  if (known && Date.now() - known.at < DAY) return known.url;
  if (!key || !ppFromPixabay(id)) return null;
  const data = await pixabay(key, { id: id.slice(3) });
  const h = data?.hits[0];
  if (!h?.webformatURL) return null;
  toResult(h);
  return h.webformatURL;
}

async function fetchImage(key: string | null, id: string): Promise<Buffer | null> {
  const cached = previews.get(id);
  if (cached) return cached;
  const url = await urlOf(key, id);
  if (!url) return null;
  const r = await get(url, 20_000);
  if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1000 || buf.length > 5_000_000) return null;
  remember(previews, id, buf, PREVIEW_MAX);
  return buf;
}

/** Прев'ю для сітки пошуку в адмінці (через сервер: Pixabay не дозволяє вставляти картинки прямими посиланнями) */
export function previewRoute(getKey: () => string | null) {
  return async (req: Request, res: Response) => {
    const id = String(req.params.id ?? "");
    if (!PP_IMAGE_ID.test(id)) return void res.status(404).end();
    try {
      const local = [imageDir(), BUNDLE_DIR].map((d) => fileOf(d, id)).find((f) => fs.existsSync(f));
      if (local) return void res.type("image/jpeg").sendFile(local);
      const buf = await fetchImage(getKey(), id);
      if (!buf) return void res.status(404).end();
      res.set("Cache-Control", "private, max-age=3600").type("image/jpeg").send(buf);
    } catch {
      res.status(502).end();
    }
  };
}

/** Завантажити картинку в бібліотеку сервера */
export async function saveImage(key: string | null, id: string): Promise<boolean> {
  if (hasImageFile(id)) return true;
  try {
    const buf = await fetchImage(key, id);
    if (!buf) return false;
    fs.mkdirSync(imageDir(), { recursive: true });
    fs.writeFileSync(fileOf(imageDir(), id), buf);
    return true;
  } catch {
    return false;
  }
}

/** Перевірити ключ одним маленьким запитом */
export async function checkKey(key: string): Promise<void> {
  await pixabay(key, { q: "cat", per_page: "3" });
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
  searches.clear();
  urls.clear();
}
