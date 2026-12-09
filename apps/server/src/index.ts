import { defineServer, defineRoom } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ROOM_NAME } from "@vechirka/shared";
import { PartyRoom } from "./rooms/PartyRoom.ts";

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
    // У продакшні той самий сервер віддає зібраний клієнт.
    if (fs.existsSync(clientDist)) {
      app.use(express.static(clientDist));
      app.get(/^\/(?!matchmake).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
    }
  },
});

await server.listen(port);
console.log(`🎉 Рятівник вечірки: сервер слухає порт ${port}`);
