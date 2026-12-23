import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { WORLD_ROOM } from "@mmo/protocol";
import type { WorldView } from "@mmo/protocol";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";

const port = 25670;
const server = createGameServer();
beforeAll(async () => { await server.listen(port); });
afterAll(async () => { await server.gracefullyShutdown(false); });

const rooms: Room[] = [];
afterEach(async () => { await Promise.all(rooms.splice(0).map((r) => r.leave().catch(() => 0))); });
const key = (c: string) => c.repeat(24);
async function join(name: string, k = key(name[0]!), creature = "cendrel") {
  const r: Room = await new Client(`http://localhost:${port}`).joinOrCreate(WORLD_ROOM, { name, creature, key: k });
  rooms.push(r);
  await until(() => view(r).players?.get(r.sessionId) !== undefined);
  return r;
}
const view = (r: Room) => r.state as unknown as WorldView;
const me = (r: Room) => view(r).players.get(r.sessionId)!;
const wait = (ms: number) => new Promise((d) => setTimeout(d, ms));
async function until(ok: () => boolean) {
  for (let i = 0; i < 100; i++) { if (ok()) return; await wait(20); }
  throw new Error("Délai dépassé");
}

test("deux joueurs se voient, et l'un voit l'autre bouger", async () => {
  const a = await join("Alice"), b = await join("Bob", undefined, "ondil");
  await until(() => view(a).players.size === 2 && view(b).players.size === 2);
  const seen = view(b).players.get(a.sessionId)!;
  expect(seen).toMatchObject({ name: "Alice", creature: "cendrel", online: true });
  const start = seen.y;
  for (let i = 1; i <= 8; i++) { a.send("move", { seq: i, x: 0, y: 1 }); await wait(50); }
  await until(() => view(b).players.get(a.sessionId)!.y > start + 1.5);
  expect(view(b).groups.size).toBe(7);
  await a.leave();
  await until(() => view(b).players.size === 1);
});
test("envoyer trop de pas ne fait pas aller plus vite, et un message absurde est ignoré", async () => {
  const a = await join("Rapide");
  const start = me(a).y;
  for (let i = 1; i <= 40; i++) a.send("move", { seq: i, x: 0, y: 50 });
  a.send("move", null); a.send("move", { seq: "x", x: {}, y: 1 });
  await wait(300);
  expect(me(a).y - start).toBeLessThan((6 + 9) * 0.25);
  expect(me(a).y).toBeGreaterThan(start);
});
test("nom déjà pris, nom invalide et créature inconnue sont refusés", async () => {
  await join("Zoé");
  await expect(join("zoé", key("q"))).rejects.toThrow(/déjà pris/);
  await expect(join("<b>x</b>", key("r"))).rejects.toThrow(/Choisis un nom/);
  await expect(join("Max", key("s"), "constructor")).rejects.toThrow(/créature/);
});
test("recharger la page rend le même personnage à la même place", async () => {
  const a = await join("Lina");
  for (let i = 1; i <= 6; i++) { a.send("move", { seq: i, x: 0, y: 1 }); await wait(50); }
  await wait(120);
  const at = me(a).y;
  const again = await join("Lina");
  expect(me(again).y).toBeCloseTo(at, 3);
  await until(() => view(again).players.size === 1);
});
test("une clé secrète n'est jamais envoyée aux autres joueurs", async () => {
  const a = await join("Discret"), b = await join("Curieux");
  await until(() => view(b).players.size === 2);
  expect(JSON.stringify(b.state)).not.toContain(key("D"));
  expect(a.sessionId).not.toBe(b.sessionId);
});
