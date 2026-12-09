import { defineServer, defineRoom } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ROOM_NAME } from "@vechirka/shared";
import { PartyRoom } from "./rooms/PartyRoom.ts";
import { isLoopbackHost, lanAddress } from "./network.ts";

const port = Number(process.env.PORT ?? 2567);
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");

const server = defineServer({
  transport: new WebSocketTransport(),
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
      res.json({ publicUrl, lanHost: isLoopbackHost(req.hostname) ? lanAddress() : null });
    });
    // У продакшні той самий сервер віддає зібраний клієнт.
    if (fs.existsSync(clientDist)) {
      app.use(express.static(clientDist));
      app.get(/^\/(?!matchmake).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
    }
  },
});

await server.listen(port);
console.log(`🎉 Рятівник вечірки: сервер слухає порт ${port}`);
const lan = lanAddress();
if (process.env.PUBLIC_URL) console.log(`   Публічна адреса: ${process.env.PUBLIC_URL}`);
else if (lan && fs.existsSync(clientDist)) {
  console.log(`   📺 Екран:    http://localhost:${port}/host`);
  console.log(`   📱 Телефони: http://${lan}:${port}  (та сама Wi-Fi мережа)`);
}
