import { defineServer, defineRoom } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { MAX_MESSAGE_BYTES } from "./net.ts";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ROOM_NAME } from "@vechirka/shared";
import { PartyRoom } from "./rooms/PartyRoom.ts";
import { isLoopbackHost, lanAddress } from "./network.ts";
import { contentStore } from "./content/store.ts";
import { adminRouter } from "./content/adminApi.ts";
import { adminPassword } from "./content/auth.ts";
import { ppImageRoute } from "./games/powerpointer/images.ts";
import { golemSheetRoute } from "./games/golem/sheets.ts";
import { reverseRouter } from "./games/reverse/tapes.ts";
import { listenSecure } from "./secure.ts";
import { cityDotsRoute } from "./games/cities/atlas.ts";
import { whereImageRoute, whereMapRoute } from "./games/where/photos.ts";
import { ttsRouter } from "./tts/index.ts";

const port = Number(process.env.PORT ?? 2567);
const dataDir = process.env.DATA_DIR ?? path.resolve(import.meta.dirname, "../data");
const store = contentStore();
const admin = adminPassword(dataDir);
/** Порт https для телефонів, які хочуть писати на власний мікрофон («Реверс», «Що це за звук?») */
let securePort: number | null = null;
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");

const server = defineServer({
  // Типова межа Colyseus — 4 КБ на повідомлення: більший малюнок у «Зіпсованому телефоні» обривав з'єднання гравця
  transport: new WebSocketTransport({ maxPayload: MAX_MESSAGE_BYTES }),
  rooms: {
    [ROOM_NAME]: defineRoom(PartyRoom),
  },
  express: (app) => {
    app.get("/health", (_req, res) => {
      res.json({ ok: true });
    });
    // Куди вести телефони з QR-коду. Якщо екран відкрито як localhost,
    // підказуємо адресу комп'ютера в локальній мережі.
    app.get("/join-info", (req, res) => {
      res.set("Access-Control-Allow-Origin", "*");
      const publicUrl = process.env.PUBLIC_URL?.replace(/\/+$/, "") || null;
      res.json({ publicUrl, lanHost: isLoopbackHost(req.hostname) ? lanAddress() : null, securePort: publicUrl ? null : securePort });
    });
    // За проксі (Render тощо) задайте TRUST_PROXY=1 — для правильних IP і secure-cookie.
    const tp = process.env.TRUST_PROXY;
    app.set("trust proxy", tp ? (/^\d+$/.test(tp) ? Number(tp) : tp === "true" ? true : tp) : "loopback");
    // Картинки «Паверпоінтера» (завантажені сервером або з вбудованого набору)
    app.get("/pp-img/:id", ppImageRoute);
    // «Де це?»: мапи без підписів і фото поточних партій
    app.get("/where/map/:name", whereMapRoute);
    app.get("/where/img/:key", whereImageRoute);
    // «Міста»: вогники на глобусі, без назв
    app.get("/cities/dots", cityDotsRoute);
    app.get("/golem/:key", golemSheetRoute);
    app.use("/reverse", reverseRouter());
    app.use("/api/admin", adminRouter({ store, password: admin.password }));
    // Озвучка ведучого безкоштовними голосами: Edge, Google, Piper (офлайн)
    app.use("/api/tts", ttsRouter({ dataDir }));
    // У продакшні той самий сервер віддає зібраний клієнт.
    if (fs.existsSync(clientDist)) {
      app.use(express.static(clientDist));
      app.get(/^\/(?!matchmake|api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
    }
  },
});

await server.listen(port);
console.log(`🎉 Рятівник вечірки: сервер слухає порт ${port}`);
if (admin.generated) console.log(`   🔑 Пароль адмінки: ${admin.password}  (задайте ADMIN_PASSWORD, щоб змінити)`);
const lan = lanAddress();
if (!process.env.PUBLIC_URL && process.env.HTTPS_PORT !== "off") securePort = await listenSecure(Number(process.env.HTTPS_PORT) || port + 1, port, dataDir, lan);
if (process.env.PUBLIC_URL) console.log(`   Публічна адреса: ${process.env.PUBLIC_URL}`);
else if (lan && fs.existsSync(clientDist)) {
  console.log(`   📺 Екран:    http://localhost:${port}/host`);
  console.log(`   📱 Телефони: http://${lan}:${port}  (та сама Wi-Fi мережа)`);
  if (securePort) console.log(`   🎙️ Мікрофон телефона («Реверс», «Що це за звук?»): https://${lan}:${securePort}  (браузер попередить про сертифікат)`);
}
