/**
 * Картинки для «Паверпоінтера»: випадкові дивні фото з відкритої бібліотеки Openverse
 * (Wikimedia Commons, Flickr, музеї — усе під Creative Commons або в суспільному надбанні).
 *
 * Сервер сам шукає й завантажує прев'ю та віддає їх за адресою /pp-img/:id —
 * телефонам у локальній мережі не потрібен інтернет, а до гравців потрапляють лише ті
 * картинки, що справді завантажилися. Якщо інтернету немає (або Openverse не відповідає),
 * гра бере вбудований запасний набір фото з суспільного надбання (assets/pp-images).
 *
 * PP_IMAGES_ONLINE=0 вимикає мережу (тести, офлайн-вечірки).
 */
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import type { PPPicture } from "@vechirka/shared";
import { shuffle } from "../util.ts";

type Photo = Extract<PPPicture, { type: "photo" }>;

/** Пошукові запити (англійською — так Openverse знаходить найбільше) */
export const PP_IMAGE_QUERIES = [
  "rubber chicken", "garden gnome", "taxidermy", "mannequin", "llama", "alpaca", "goat", "pigeon", "ostrich", "emu",
  "creepy doll", "clown", "mime", "ventriloquist dummy", "mascot costume", "hot dog costume", "dog costume", "cat in box",
  "inflatable", "bouncy castle", "giant vegetable", "giant pumpkin", "vintage advertisement", "retro robot", "strange sculpture",
  "gargoyle", "roadside attraction", "giant statue", "lawn flamingo", "scarecrow", "rubber duck", "traffic cone", "shopping cart",
  "bathtub", "weird hat", "mustache", "wig", "beard competition", "synchronized swimming", "unicycle", "accordion", "bagpipes",
  "tuba", "balloon animal", "puppet", "toy dinosaur", "teddy bear", "goat yoga", "cosplay", "beekeeper", "astronaut costume",
  "tin foil", "cactus", "mushroom", "toaster", "vacuum cleaner", "typewriter", "rotary phone", "jelly dessert", "sausage",
  "cheese wheel", "pickle", "banana", "lobster", "octopus", "crab", "hedgehog", "frog", "owl", "sheep", "pug", "capybara",
  "victorian photograph", "old diving suit", "medieval painting", "office cubicle", "conference room", "costume party",
  "parade float", "carnival", "wax museum", "funny face", "strange vehicle", "tiny house", "giant chair", "fountain statue",
];

const api = () => (process.env.PP_IMAGES_API ?? "https://api.openverse.org/v1").replace(/\/+$/, "");
const HEADERS = { "User-Agent": "vechirka-party-game/1.0" };
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BUNDLE_DIR = path.resolve(import.meta.dirname, "../../../assets/pp-images");

const online = () => process.env.PP_IMAGES_ONLINE !== "0";

interface RemoteImage {
  id: string;
  title: string;
  creator: string | null;
  license: string;
  license_version?: string | null;
  source: string;
  mature?: boolean;
  width?: number | null;
  height?: number | null;
  unstable__sensitivity?: string[];
  tags?: { name: string }[] | null;
}

/** Позначка mature у бібліотеці ставиться не завжди — відсіюємо ще й за словами в назві й тегах */
const BLOCKED =
  /\b(nude|naked|nudity|nsfw|sexy|erotic|porn|fetish|bdsm|lingerie|bikini|topless|breast|blood|bloody|gore|corpse|dead|death|kill|murder|war|soldier|weapon|gun|rifle|nazi|swastika|holocaust|execution|injur\w*|wound\w*|surgery|autopsy|skull|cigarettes?|smoking|drugs?|cocaine)\b/i;
const clean = (x: RemoteImage) => !BLOCKED.test([x.title, ...(x.tags ?? []).map((t) => t.name)].join(" "));

/** «CC BY-SA 2.0», «CC0», «суспільне надбання» */
export function licenseLabel(license: string, version?: string | null) {
  const l = license.toLowerCase();
  if (l === "pdm") return "суспільне надбання";
  if (l === "cc0") return "CC0";
  return `CC ${l.toUpperCase()}${version ? ` ${version}` : ""}`;
}

function toPhoto(r: { id: string; title?: string | null; creator?: string | null; license: string; license_version?: string | null; source: string }): Photo {
  const source = r.source.replace(/_/g, " ");
  return {
    type: "photo",
    id: r.id,
    title: (r.title ?? "").slice(0, 120),
    credit: `${r.creator?.trim() || "автор невідомий"} · ${licenseLabel(r.license, r.license_version)} · ${source}`,
  };
}

// ---------- Вбудований запасний набір ----------

let bundle: Photo[] | null = null;
/** Фото, що лежать у репозиторії: працюють без інтернету */
export function bundledPhotos(): Photo[] {
  if (bundle) return bundle;
  try {
    const credits = JSON.parse(fs.readFileSync(path.join(BUNDLE_DIR, "credits.json"), "utf8")) as RemoteImage[];
    bundle = credits.filter((c) => ID_RE.test(c.id) && fs.existsSync(path.join(BUNDLE_DIR, `${c.id}.jpg`))).map(toPhoto);
  } catch {
    bundle = [];
  }
  return bundle;
}

// ---------- Кеш завантажених прев'ю (у пам'яті сервера) ----------

const CACHE_MAX = 400;
const cache = new Map<string, { buf: Buffer; type: string }>();

function remember(id: string, buf: Buffer, type: string) {
  cache.delete(id);
  cache.set(id, { buf, type });
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
}

/** Віддає картинку для /pp-img/:id */
export function ppImageRoute(req: Request, res: Response) {
  const id = String(req.params.id ?? "");
  if (!ID_RE.test(id)) return void res.status(404).end();
  const hit = cache.get(id);
  res.set("Cache-Control", "public, max-age=86400");
  if (hit) return void res.type(hit.type).send(hit.buf);
  const file = path.join(BUNDLE_DIR, `${id}.jpg`);
  if (fs.existsSync(file)) return void res.sendFile(file);
  res.status(404).end();
}

// ---------- Openverse ----------

const SEARCH_TTL = 6 * 60 * 60_000;
const searches = new Map<string, { at: number; results: RemoteImage[] }>();
/** Після мережевої помилки якийсь час не смикаємо Openverse, а одразу беремо запасні фото */
let pausedUntil = 0;

async function get(url: string, timeout = 10_000) {
  return fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeout) });
}

async function search(q: string, page: number): Promise<RemoteImage[] | null> {
  const key = `${q}|${page}`;
  const hit = searches.get(key);
  if (hit && Date.now() - hit.at < SEARCH_TTL) return hit.results;
  const url = `${api()}/images/?${new URLSearchParams({ q, page: String(page), page_size: "20", aspect_ratio: "wide", mature: "false" })}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    let r: globalThis.Response;
    try {
      r = await get(url);
    } catch {
      pausedUntil = Date.now() + 2 * 60_000;
      return null;
    }
    if (r.ok) {
      const data = (await r.json().catch(() => null)) as { results?: RemoteImage[] } | null;
      const results = (data?.results ?? []).filter(
        (x) => ID_RE.test(x.id) && !x.mature && !x.unstable__sensitivity?.length && clean(x) && (!x.width || !x.height || x.width / x.height < 2.4),
      );
      searches.set(key, { at: Date.now(), results });
      return results;
    }
    if (r.status === 429) {
      const wait = Number(r.headers.get("retry-after")) || 10;
      if (wait > 20) {
        pausedUntil = Date.now() + wait * 1000;
        return null;
      }
      await new Promise((ok) => setTimeout(ok, wait * 1000));
    } else if (r.status < 500) return [];
    else await new Promise((ok) => setTimeout(ok, 1500));
  }
  return null;
}

async function download(id: string) {
  if (cache.has(id)) return true;
  try {
    const r = await get(`${api()}/images/${id}/thumb/`, 15_000);
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !type.startsWith("image/")) return false;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 3000 || buf.length > 3_000_000) return false;
    remember(id, buf, type);
    return true;
  } catch {
    return false;
  }
}

/**
 * Стрічка картинок для однієї гри: у фоні шукає й завантажує фото,
 * а take() миттєво видає готове (або запасне з вбудованого набору).
 */
export class ImageFeed {
  private ready: Photo[] = [];
  private spare: Photo[];
  private stopped = false;
  /** Завершується, коли фоновий пошук закінчив роботу */
  readonly done: Promise<void>;

  constructor(
    private random: () => number,
    private need: number,
    /** Що вже траплялося в цій кімнаті */
    private used: Set<string>,
  ) {
    this.spare = shuffle(bundledPhotos(), random);
    this.done =
      online() && Date.now() >= pausedUntil
        ? this.run()
            .catch(() => {})
            .then(() => this.report())
        : Promise.resolve();
  }

  private async run() {
    const queries = shuffle(PP_IMAGE_QUERIES, this.random);
    const budget = Math.min(queries.length, Math.ceil(this.need / 2) + 6);
    let failures = 0;
    for (let i = 0; i < budget && !this.stopped && this.ready.length < this.need; i++) {
      const results = await search(queries[i], 1 + Math.floor(this.random() * 3));
      if (results === null) {
        if (++failures >= 2) pausedUntil = Math.max(pausedUntil, Date.now() + 2 * 60_000);
        if (Date.now() < pausedUntil) return;
        continue;
      }
      // По 1–2 фото з кожного запиту й від різних авторів — щоб було різноманітно
      const seen = new Set<string>();
      const picks = shuffle(results, this.random)
        .filter((x) => !this.used.has(`img:${x.id}`) && !seen.has(x.creator ?? "") && seen.add(x.creator ?? ""))
        .slice(0, 2);
      const ok = await Promise.all(picks.map((x) => download(x.id)));
      if (this.stopped) return;
      picks.forEach((x, k) => {
        if (!ok[k] || this.ready.some((p) => p.id === x.id)) return;
        this.ready.push(toPhoto(x));
        this.fetched++;
      });
    }
  }

  private fetched = 0;

  private report() {
    if (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT) return;
    console.log(
      this.fetched
        ? `🖼️  «Паверпоінтер»: з Openverse завантажено ${this.fetched} фото`
        : "🖼️  «Паверпоінтер»: Openverse недоступний — беремо вбудовані фото",
    );
  }

  /** Наступна картинка: свіже фото з мережі, інакше — з вбудованого набору */
  take(): Photo | null {
    const fresh = this.ready.shift();
    const photo = fresh ?? this.spare.find((p) => !this.used.has(`img:${p.id}`)) ?? this.spare[0] ?? null;
    if (!photo) return null;
    this.used.add(`img:${photo.id}`);
    if (!fresh) this.spare.push(...this.spare.splice(this.spare.indexOf(photo), 1));
    return photo;
  }

  /** Скільки фото з мережі вже готові */
  get onlineReady() {
    return this.ready.length;
  }

  stop() {
    this.stopped = true;
  }
}

/** Для тестів: забути кеші й паузу */
export function resetImageCaches() {
  cache.clear();
  searches.clear();
  pausedUntil = 0;
}
