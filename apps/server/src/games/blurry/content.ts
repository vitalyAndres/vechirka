/** Кадри «Сліпошарого еліаса»: assets/blurry/items.json (картинки поруч, автори — у credits.json) */
import fs from "node:fs";
import path from "node:path";
import type { BlurryKind } from "@vechirka/shared";
import { bundledPhoto } from "../where/photos.ts";

export interface BlurryItem {
  id: string;
  kind: Exclude<BlurryKind, "photo">;
  answer: string;
  /** Що ще зараховуємо */
  accept: string[];
  /** Хибні варіанти для сцен */
  wrong?: string[];
  w: number;
  h: number;
  credit: string;
  note?: string;
  /** Фото, спільне з «Де це?» */
  file?: string;
}

const DIR = path.resolve(import.meta.dirname, "../../../assets/blurry");
let cache: BlurryItem[] | null = null;
export const blurryItems = (): BlurryItem[] => (cache ??= JSON.parse(fs.readFileSync(path.join(DIR, "items.json"), "utf8")) as BlurryItem[]);
export const blurryFile = (x: BlurryItem) => (x.file ? bundledPhoto(x.file) : path.join(DIR, "img", `${x.id}.webp`));
