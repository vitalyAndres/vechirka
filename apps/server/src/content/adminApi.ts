import express, { type Request, type Response } from "express";
import { CONTENT_SPECS, GAMES, GENERATE_MAX, toList, type GenerateReport, type ItemStatus, type PPAddReport, type PPKeyState } from "@vechirka/shared";
import type { ContentStore } from "./store.ts";
import { AdminAuth } from "./auth.ts";
import { parseCsv, rowsToRecords, toCsv } from "./csv.ts";
import { AiError, aiConfigured, claudeGenerator, type DraftGenerator } from "./ai.ts";
import { adminPhotoRoute, pruneAdminPhotos, saveAdminPhoto } from "../games/where/photos.ts";
import { ImageSearchError, checkKey, previewRoute, pruneImages, saveImage, searchImages } from "../games/powerpointer/images.ts";

const STATUSES: ItemStatus[] = ["draft", "approved"];
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 5000) : []);

export interface AdminOptions {
  store: ContentStore;
  password: string;
  generate?: DraftGenerator;
}

/** REST API адмінки: /api/admin/... */
export function adminRouter({ store, password, generate = claudeGenerator }: AdminOptions) {
  const auth = new AdminAuth(password);
  const r = express.Router();
  r.use(express.json({ limit: "2mb" }));

  r.post("/login", (req, res) => auth.login(req, res));
  r.post("/logout", (req, res) => auth.logout(req, res));
  r.get("/me", (req, res) => res.json({ authed: auth.isAuthed(req) }));

  r.use(auth.guard);

  r.get("/meta", (_req, res) => {
    res.json({
      games: GAMES.filter((g) => CONTENT_SPECS[g.id]).map((g) => ({ id: g.id, title: g.title, emoji: g.emoji })),
      ai: { configured: aiConfigured(), max: GENERATE_MAX },
    });
  });

  // ---------- Набори ----------

  r.get("/packs", (req, res) => res.json(store.listPacks(str(req.query.game) || undefined)));

  r.post("/packs", (req, res) => {
    const game = str(req.body.game);
    const title = str(req.body.title, 60);
    if (!CONTENT_SPECS[game]) return res.status(400).json({ error: "Невідома гра" });
    if (!title) return res.status(400).json({ error: "Вкажіть назву набору" });
    res.json(store.createPack({ game, title, description: str(req.body.description, 300), adult: req.body.adult === true }));
  });

  r.patch("/packs/:id", (req, res) => {
    const patch: Record<string, unknown> = {};
    if ("title" in req.body) {
      const title = str(req.body.title, 60);
      if (!title) return res.status(400).json({ error: "Назва не може бути порожньою" });
      patch.title = title;
    }
    if ("description" in req.body) patch.description = str(req.body.description, 300);
    if (typeof req.body.adult === "boolean") patch.adult = req.body.adult;
    if (typeof req.body.enabled === "boolean") patch.enabled = req.body.enabled;
    const pack = store.updatePack(String(req.params.id), patch);
    if (!pack) return res.status(404).json({ error: "Набір не знайдено" });
    res.json(pack);
  });

  /** Після видалень — прибрати з диска картинки, яких більше немає в жодному наборі */
  const prune = () => {
    try {
      pruneImages(store.imageIds());
      pruneAdminPhotos(store.wherePhotoIds());
    } catch (e) {
      console.error("Не вдалося прибрати картинки:", e);
    }
  };

  r.delete("/packs/:id", (req, res) => {
    if (!store.deletePack(String(req.params.id))) return res.status(404).json({ error: "Набір не знайдено" });
    prune();
    res.json({ ok: true });
  });

  // ---------- Елементи ----------

  const packOr404 = (req: Request, res: Response) => {
    const pack = store.getPack(String(req.params.id));
    if (!pack) res.status(404).json({ error: "Набір не знайдено" });
    return pack;
  };

  r.get("/packs/:id/items", (req, res) => {
    if (!packOr404(req, res)) return;
    res.json(store.listItems(String(req.params.id)));
  });

  r.post("/packs/:id/items", (req, res) => {
    if (!packOr404(req, res)) return;
    const status: ItemStatus = req.body.status === "draft" ? "draft" : "approved";
    const result = store.createItem(String(req.params.id), req.body.data ?? {}, status, "manual");
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result.item);
  });

  r.patch("/items/:itemId", (req, res) => {
    const status = STATUSES.includes(req.body.status) ? (req.body.status as ItemStatus) : undefined;
    const result = store.updateItem(String(req.params.itemId), { data: req.body.data, status });
    if (!result.ok) return res.status(result.error === "Не знайдено" ? 404 : 400).json({ error: result.error });
    res.json(result.item);
  });

  r.post("/items/bulk", (req, res) => {
    const list = ids(req.body.ids);
    if (req.body.action === "delete") {
      const changed = store.deleteItems(list);
      prune();
      return res.json({ changed });
    }
    if (STATUSES.includes(req.body.action)) return res.json({ changed: store.setStatus(list, req.body.action) });
    res.status(400).json({ error: "Невідома дія" });
  });

  // ---------- CSV ----------

  r.post("/packs/:id/import", (req, res) => {
    const pack = packOr404(req, res);
    if (!pack) return;
    if (CONTENT_SPECS[pack.game].media) return res.status(400).json({ error: "Картинки додаються через пошук картинок" });
    if (CONTENT_SPECS[pack.game].photo) return res.status(400).json({ error: "Фото додаються по одному: з міткою на мапі" });
    const text = typeof req.body.csv === "string" ? req.body.csv : "";
    if (!text.trim()) return res.status(400).json({ error: "Порожній файл" });
    const spec = CONTENT_SPECS[pack.game];
    const { records, headerLine } = rowsToRecords(parseCsv(text), spec.csvColumns);
    if (records.length > 5000) return res.status(400).json({ error: "Забагато рядків (до 5000 за раз)" });
    const status: ItemStatus = req.body.status === "approved" ? "approved" : "draft";
    const report = store.addMany(pack.id, records, status, "import", req.body.dryRun === true);
    // Номери рядків — як у файлі
    if (headerLine) for (const e of report.errors) e.line += 1;
    res.json(report);
  });

  r.get("/packs/:id/export.csv", (req, res) => {
    const pack = packOr404(req, res);
    if (!pack) return;
    const spec = CONTENT_SPECS[pack.game];
    const status = STATUSES.includes(req.query.status as ItemStatus) ? req.query.status : null;
    const rows = store
      .listItems(pack.id)
      .filter((i) => !status || i.status === status)
      .reverse()
      .map((i) => spec.csvColumns.map((c) => (Array.isArray(i.data[c]) ? (i.data[c] as string[]).join(" | ") : String(i.data[c] ?? ""))));
    const name = `${pack.game}-${pack.title}`.replace(/[^\p{L}\p{N}-]+/gu, "_");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name)}.csv`);
    // BOM — щоб Excel правильно показав кирилицю
    res.send("﻿" + toCsv([spec.csvColumns, ...rows]));
  });

  // ---------- ШІ ----------

  r.post("/packs/:id/generate", async (req, res) => {
    const pack = packOr404(req, res);
    if (!pack) return;
    if (CONTENT_SPECS[pack.game].media) return res.status(400).json({ error: "Картинки додаються через пошук картинок" });
    if (CONTENT_SPECS[pack.game].photo) return res.status(400).json({ error: "Фото додаються по одному: з міткою на мапі" });
    const count = Math.max(1, Math.min(GENERATE_MAX, Number(req.body.count) || 10));
    const kind = ["duel", "showdown", "mix"].includes(req.body.kind) ? req.body.kind : "mix";
    try {
      const raw = await generate({
        pack,
        count,
        topic: str(req.body.topic, 200),
        notes: str(req.body.notes, 1000),
        kind,
        existing: store.sampleSummaries(pack.game, pack.id, 150),
      });
      const spec = CONTENT_SPECS[pack.game];
      const report: GenerateReport = { added: 0, rejected: [] };
      for (const item of raw.slice(0, count)) {
        const result = store.createItem(pack.id, item, "draft", "ai");
        if (result.ok) report.added++;
        else report.rejected.push({ text: spec.summary({ ...item, accept: toList(item.accept) } as never) || "?", error: result.error });
      }
      res.json(report);
    } catch (e) {
      if (e instanceof AiError) return res.status(502).json({ error: e.message });
      console.error("Помилка генерації:", e);
      res.status(500).json({ error: "Не вдалося згенерувати. Подробиці — у журналі сервера" });
    }
  });

  // ---------- Фото для «Де це?» ----------

  /** Фото вже зменшене в браузері; координати зйомки та інші метадані сервер викидає */
  r.post("/where/photo", (req, res) => {
    const img = typeof req.body?.img === "string" ? req.body.img : "";
    const id = img ? saveAdminPhoto(Buffer.from(img, "base64")) : null;
    if (!id) return res.status(400).json({ error: "Це не схоже на фото" });
    res.json({ id });
  });

  r.get("/where/photo/:id", adminPhotoRoute);

  // ---------- Картинки «Паверпоінтера»: пошук у Pixabay ----------

  const pixabayKey = () => process.env.PIXABAY_API_KEY?.trim() || store.getSetting("pixabay_key");
  const keyState = (): PPKeyState => ({ configured: !!pixabayKey(), fromEnv: !!process.env.PIXABAY_API_KEY?.trim() });

  r.get("/pp/key", (_req, res) => res.json(keyState()));

  r.post("/pp/key", async (req, res) => {
    if (keyState().fromEnv) return res.status(400).json({ error: "Ключ задано змінною PIXABAY_API_KEY на сервері" });
    const key = str(req.body?.key, 100);
    if (!key) {
      store.setSetting("pixabay_key", null);
      return res.json(keyState());
    }
    if (!/^[0-9a-zA-Z-]{10,60}$/.test(key)) return res.status(400).json({ error: "Це не схоже на ключ Pixabay" });
    try {
      await checkKey(key);
    } catch (e) {
      if (e instanceof ImageSearchError) return res.status(400).json({ error: e.message });
      throw e;
    }
    store.setSetting("pixabay_key", key);
    res.json(keyState());
  });

  r.get("/pp/search", async (req, res) => {
    const q = str(req.query.q, 100);
    if (!q) return res.status(400).json({ error: "Введіть, що шукати" });
    const key = pixabayKey();
    if (!key) return res.status(400).json({ error: "Спершу додайте ключ Pixabay" });
    const page = Math.max(1, Math.min(25, Number(req.query.page) || 1));
    try {
      const ids = store.imageIds();
      res.json(await searchImages(key, q, page, (id) => ids.has(id)));
    } catch (e) {
      if (e instanceof ImageSearchError) return res.status(502).json({ error: e.message });
      console.error("Пошук картинок:", e);
      res.status(500).json({ error: "Не вдалося виконати пошук" });
    }
  });

  r.get("/pp/preview/:id", previewRoute(pixabayKey));

  r.post("/packs/:id/pp-images", async (req, res) => {
    const pack = packOr404(req, res);
    if (!pack) return;
    if (pack.game !== "powerpointer") return res.status(400).json({ error: "Це не набір картинок" });
    const list: Record<string, unknown>[] = Array.isArray(req.body.images) ? req.body.images.slice(0, 200) : [];
    const spec = CONTENT_SPECS.powerpointer;
    const report: PPAddReport = { added: 0, duplicates: 0, failed: 0 };
    const have = store.imageIds();
    for (const raw of list) {
      const v = spec.validate(raw && typeof raw === "object" ? raw : {});
      if (!v.ok) {
        report.failed++;
        continue;
      }
      if (have.has(v.data.id)) {
        report.duplicates++;
        continue;
      }
      if (!(await saveImage(pixabayKey(), v.data.id))) {
        report.failed++;
        continue;
      }
      const result = store.createItem(pack.id, v.data, "approved", "manual");
      if (result.ok) {
        report.added++;
        have.add(v.data.id);
      } else report.duplicates++;
    }
    res.json(report);
  });

  r.use((_req, res) => res.status(404).json({ error: "Не знайдено" }));
  return r;
}
