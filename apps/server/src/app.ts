import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { loadContent, loadWorld } from "@mmo/content";
import { WORLD_ROOM } from "@mmo/protocol";
import express from "express";
import { WorldRoom } from "./world-room.ts";

const CLIENT = fileURLToPath(new URL("../../client/dist", import.meta.url));

/** Un seul programme sert la page du jeu et le monde : une seule adresse à partager. */
export function createGameServer() {
  const content = loadContent();
  const world = loadWorld(content);
  return defineServer({
    rooms: { [WORLD_ROOM]: defineRoom(WorldRoom, { content, world }) },
    transport: new WebSocketTransport({ maxPayload: 4096 }),
    auth: false,
    greet: false,
    express: (app) => {
      app.disable("x-powered-by");
      if (existsSync(CLIENT)) app.use(express.static(CLIENT));
    },
  });
}
