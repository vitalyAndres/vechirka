import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import type { TelDrawing } from "@vechirka/shared";

/**
 * Малюнки на час гри лежать у пам'яті за випадковим ключем, а в стані гри — лише адреси:
 * інакше кожен голос ганяв би всі штрихи на кожен телефон.
 */
const sheets = new Map<string, string>();

export function putSheet(d: TelDrawing): string {
  const key = randomBytes(12).toString("hex");
  sheets.set(key, JSON.stringify(d));
  return `/golem/${key}`;
}
export const dropSheet = (url: string) => void sheets.delete(url.split("/").pop()!);
export const sheetCount = () => sheets.size;

export function golemSheetRoute(req: Request, res: Response) {
  const json = sheets.get(String(req.params.key));
  if (!json) return void res.status(404).end();
  res.set("Access-Control-Allow-Origin", "*").set("Cache-Control", "private, max-age=3600").type("json").send(json);
}
