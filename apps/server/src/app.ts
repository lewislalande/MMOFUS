import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { loadContent, loadInteriors, loadWorld } from "@mmo/content";
import { ESSAI_ROOM } from "@mmo/game-core/essai";
import { WORLD_ROOM } from "@mmo/protocol";
import compression from "compression";
import express from "express";
import { EssaiRoom } from "./essai-room.ts";
import { MemoryStore } from "./store.ts";
import type { Store } from "./store.ts";
import { WorldRoom } from "./world-room.ts";

const CLIENT = fileURLToPath(new URL("../../client/dist", import.meta.url));

/** Numéro de la page servie, ou null sans page construite (tests, développement). */
export function servedVersion(): string | null {
  if (!existsSync(`${CLIENT}/index.html`)) return null;
  return /name="mmofus-version" content="([^"]+)"/.exec(readFileSync(`${CLIENT}/index.html`, "utf8"))?.[1] ?? null;
}

/** Un seul programme sert la page du jeu et le monde : une seule adresse à partager. */
export function createGameServer(content = loadContent(), world = loadWorld(content), version: string | null = null, store: Store = new MemoryStore(), interiors = loadInteriors(content, world)) {
  return defineServer({
    rooms: { [WORLD_ROOM]: defineRoom(WorldRoom, { content, world, interiors, version, store }), [ESSAI_ROOM]: defineRoom(EssaiRoom) },
    transport: new WebSocketTransport({ maxPayload: 4096 }),
    auth: false,
    greet: false,
    express: (app) => {
      app.disable("x-powered-by");
      app.get("/sante", (_, res) => { res.type("text").send("ok"); });
      // Fichiers compressés, et gardés par le navigateur : l'hébergement gratuit limite le volume envoyé.
      app.use(compression());
      app.use("/assets", express.static(`${CLIENT}/assets`, { immutable: true, maxAge: "1y" }));
      if (existsSync(CLIENT)) app.use(express.static(CLIENT, { setHeaders: (res) => { res.setHeader("Cache-Control", "no-cache"); } }));
    },
  });
}
