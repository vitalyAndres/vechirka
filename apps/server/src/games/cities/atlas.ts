import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { citFirst, citNorm, type CitArea, type LatLon } from "@vechirka/shared";
import { editDistance } from "../util.ts";
import { areaAt } from "../where/geo.ts";

export interface City {
  name: string;
  at: LatLon;
  cc: string;
  /** 1 — знають усі … 4 — перлина */
  rare: number;
  capital: boolean;
  /** Область (лише Україна) */
  oblast: string;
  /** Перша літера: мала, ґ як г */
  first: string;
}

interface CitiesFile {
  cities: [string, number, number, string, number, number, string][];
  alias: Record<string, string>;
  old: Record<string, string>;
  countries: Record<string, [string, string]>;
}

const file = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../../assets/cities/cities.json"), "utf8")) as CitiesFile;

export const CITIES: City[] = file.cities.map(([name, la, lo, cc, rare, cap, oblast]) => ({ name, at: [la, lo], cc, rare, capital: !!cap, oblast, first: citFirst(name) }));
const UKRAINE = CITIES.filter((c) => c.cc === "UA");
export const cityPool = (area: CitArea) => (area === "ukraine" ? UKRAINE : CITIES);

export const placeOf = (c: City, area: CitArea) => (area === "ukraine" ? c.oblast : (file.countries[c.cc]?.[0] ?? ""));
/** Що зафарбувати на глобусі: країна або область */
export const spotOf = (c: City, area: CitArea) => (area === "world" ? c.cc : (areaAt("ukraine", c.at, 30)?.id ?? c.oblast));

const byNorm = new Map<string, City>();
for (const c of CITIES) {
  const k = citNorm(c.name);
  const was = byNorm.get(k);
  if (!was || c.rare < was.rare) byNorm.set(k, c);
}
export const cityNamed = (name: string) => byNorm.get(citNorm(name)) ?? null;
const alias = new Map(Object.entries(file.alias).map(([a, b]) => [citNorm(a), { city: cityNamed(b)!, first: citFirst(a) }]));
const old = new Map(Object.entries(file.old).map(([a, b]) => [citNorm(a), b]));
const countries = new Set(Object.values(file.countries).map(([n]) => citNorm(n)));

export type Found =
  | { kind: "city"; city: City; firsts: string[] }
  | { kind: "maybe"; city: City }
  | { kind: "old"; now: string }
  | { kind: "country" }
  | { kind: "unknown" };

/** Шукає місто за тим, що написали; schoolish — на описку відповідаємо «може, це…» */
export function findCity(text: string, area: CitArea, letter: string, free: (c: City) => boolean): Found {
  const q = citNorm(text);
  if (q.length < 2) return { kind: "unknown" };
  const exact = byNorm.get(q);
  if (exact) return { kind: "city", city: exact, firsts: [exact.first] };
  const al = alias.get(q);
  if (al) return { kind: "city", city: al.city, firsts: [al.city.first, al.first] };
  const now = old.get(q);
  if (now) return { kind: "old", now };
  if (countries.has(q)) return { kind: "country" };
  const allow = q.length <= 3 ? 0 : q.length <= 6 ? 1 : 2;
  let best: { city: City; score: number } | null = null;
  if (allow)
    for (const c of cityPool(area)) {
      if (c.first !== letter || !free(c)) continue;
      const k = citNorm(c.name);
      if (Math.abs(k.length - q.length) > allow) continue;
      const d = editDistance(q, k);
      if (d > allow) continue;
      const score = d * 10 + c.rare;
      if (!best || score < best.score) best = { city: c, score };
    }
  return best ? { kind: "maybe", city: best.city } : { kind: "unknown" };
}

/** Вогники для глобуса: літера → [широта, довгота, рідкісність, чи в Україні]. Без назв: це натяк, а не шпаргалка */
let dots: string | null = null;
export function cityDotsRoute(_: Request, res: Response) {
  if (!dots) {
    const by: Record<string, number[][]> = {};
    for (const c of CITIES) (by[c.first] ??= []).push([c.at[0], c.at[1], c.rare, c.cc === "UA" ? 1 : 0]);
    dots = JSON.stringify(by);
  }
  res.set({ "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" });
  res.type("application/json").send(dots);
}
