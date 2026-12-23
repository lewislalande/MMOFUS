import { Client } from "@colyseus/sdk";
import { WORLD_ROOM } from "@mmo/protocol";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";

const server = createGameServer(undefined, undefined, "v2");
beforeAll(async () => { await server.listen(25671); });
afterAll(async () => { await server.gracefullyShutdown(false); });

test("une page d'une ancienne version est refusée, la bonne version entre", async () => {
  const go = (version?: string) => new Client("http://localhost:25671").joinOrCreate(WORLD_ROOM, { mode: "create", name: "Magz", password: "secret-de-test", creature: "ondil", version });
  await expect(go()).rejects.toThrow(/Recharge la page/);
  await expect(go("v1")).rejects.toThrow(/Recharge la page/);
  const r = await go("v2");
  expect(r.sessionId).toBeTruthy();
  await r.leave();
});
