import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { WORLD_ROOM } from "@mmo/protocol";
import type { WorldView } from "@mmo/protocol";
import { loadContent, loadWorld } from "@mmo/content";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";
import { MemoryStore } from "../src/store.ts";

const port = 25670;
const store = new MemoryStore();
const server = createGameServer(undefined, undefined, null, store);
beforeAll(async () => { await server.listen(port); });
afterAll(async () => { await server.gracefullyShutdown(false); });

const rooms: Room[] = [];
afterEach(async () => { await Promise.all(rooms.splice(0).map((r) => r.leave().catch(() => 0))); });
const PASS = "secret-de-test";
const enter = (options: unknown): Promise<Room> => new Client(`http://localhost:${port}`).joinOrCreate(WORLD_ROOM, options as object);
const tokens = new Map<Room, string>();
async function join(name: string, creature = "cendrel") {
  const r = await enter({ mode: "create", name, password: PASS, creature });
  r.onMessage("welcome", (w: { token: string }) => { tokens.set(r, w.token); });
  rooms.push(r);
  await until(() => tokens.has(r));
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
  const a = await join("Alice"), b = await join("Bob", "ondil");
  await until(() => view(a).players.size === 2 && view(b).players.size === 2);
  const seen = view(b).players.get(a.sessionId)!;
  expect(seen).toMatchObject({ name: "Alice", creature: "cendrel", online: true });
  const start = seen.y;
  for (let i = 1; i <= 8; i++) { a.send("move", { seq: i, x: 0, y: 1 }); await wait(50); }
  await until(() => view(b).players.get(a.sessionId)!.y > start + 1.5);
  expect(view(b).groups.size).toBe(loadWorld(loadContent()).groups.length);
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
test("nom déjà pris, nom invalide, mot de passe trop court et créature inconnue sont refusés", async () => {
  await join("Zoé");
  await expect(join("zoé")).rejects.toThrow(/déjà pris/);
  await expect(join("<b>x</b>")).rejects.toThrow(/Choisis un nom/);
  await expect(join("Max", "constructor")).rejects.toThrow(/créature/);
  await expect(enter({ mode: "create", name: "Max", password: "123", creature: "ondil" })).rejects.toThrow(/mot de passe/);
  await expect(enter({ name: "Max", key: "k".repeat(24) })).rejects.toThrow(/Recharge/);
});
test("le jeton rend le même personnage à la même place, et remplace l'ancienne connexion", async () => {
  const a = await join("Lina");
  for (let i = 1; i <= 6; i++) { a.send("move", { seq: i, x: 0, y: 1 }); await wait(50); }
  await wait(120);
  const at = me(a).y, id = me(a).id;
  const again = await enter({ mode: "token", token: tokens.get(a) });
  rooms.push(again);
  await until(() => view(again).players?.get(again.sessionId) !== undefined);
  expect(me(again)).toMatchObject({ id, name: "Lina" });
  expect(me(again).y).toBeCloseTo(at, 3);
  await until(() => view(again).players.size === 1);
  await expect(enter({ mode: "token", token: "faux" })).rejects.toThrow(/Reconnecte-toi/);
});
test("le mot de passe rouvre le compte ; un mauvais est refusé, puis freiné", async () => {
  const a = await join("Nora", "ondil");
  await a.leave();
  const back = await enter({ mode: "login", name: "NORA", password: PASS });
  rooms.push(back);
  await until(() => view(back).players?.get(back.sessionId) !== undefined);
  expect(me(back)).toMatchObject({ name: "Nora", creature: "ondil" });
  await expect(enter({ mode: "login", name: "Inconnu", password: PASS })).rejects.toThrow(/pas le bon/);
  for (let i = 0; i < 5; i++) await expect(enter({ mode: "login", name: "Nora", password: "mauvais-mot" })).rejects.toThrow(/pas le bon/);
  await expect(enter({ mode: "login", name: "Nora", password: PASS })).rejects.toThrow(/Trop d'essais/);
});
test("ni mot de passe ni jeton ne sont envoyés aux autres joueurs ou gardés en clair", async () => {
  const a = await join("Discret"), b = await join("Curieux");
  await until(() => view(b).players.size === 2);
  const seen = JSON.stringify(b.state), kept = JSON.stringify(await store.byName("Discret"));
  for (const secret of [PASS, tokens.get(a)!]) { expect(seen).not.toContain(secret); expect(kept).not.toContain(secret); }
  expect(seen).not.toContain("scrypt");
});
test("la position est enregistrée au départ, et tout l'est à l'arrêt du serveur", async () => {
  const a = await join("Tom");
  const y0 = me(a).y;
  for (let i = 1; i <= 6; i++) { a.send("move", { seq: i, x: 0, y: 1 }); await wait(50); }
  await wait(150);
  await a.leave();
  await wait(100);
  expect((await store.byName("Tom"))!.y).toBeGreaterThan(y0 + 1);
});
test("groupe : inviter, accepter, refuser, quitter", async () => {
  const [a, b, c] = [await join("Ana"), await join("Ben"), await join("Cléo")];
  const invited: string[] = [], notices: string[] = [];
  b.onMessage("invited", (i: { from: string }) => { invited.push(i.from); });
  c.onMessage("invited", (i: { from: string }) => { invited.push(i.from); });
  a.onMessage("notice", (n: string) => { notices.push(n); });
  a.send("invite", me(b).id);
  await until(() => invited.length === 1);
  b.send("answer", { from: invited[0], accept: true });
  await until(() => me(a).party !== "" && me(a).party === me(b).party);
  a.send("invite", me(c).id);
  await until(() => invited.length === 2);
  c.send("answer", { from: invited[1], accept: false });
  await until(() => notices.some((n) => /Cléo a refusé/.test(n)));
  // Répondre sans invitation ne fait pas entrer.
  c.send("answer", { from: me(a).id, accept: true });
  await wait(150);
  expect(me(c).party).toBe("");
  b.send("leaveParty", null);
  await until(() => me(a).party === "" && me(b).party === "");
});
