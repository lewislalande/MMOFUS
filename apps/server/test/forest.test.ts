import { loadContent, loadWorld } from "@mmo/content";
import { createCharacter, doorOf } from "@mmo/game-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";
import { hashPassword } from "../src/auth.ts";
import { MemoryStore } from "../src/store.ts";
import { enter, SECRET, until, wait } from "./player.ts";

// Le vrai monde, avec un seul groupe : une Suiflore presque battue, juste au-dessus du refuge de la forêt.
const content = loadContent();
content.monsters.suiflore!.hp = 1;
const world = loadWorld(content);
const building = (id: string) => world.buildings.find((b) => b.id === id)!;
const npc = (id: string) => world.npcs.find((n) => n.id === id)!;
const start = doorOf(building("soin-foret"));
world.groups = [{ id: "seule", encounter: "suiflore-seule", x: start.x + 6, y: start.y + 2, radius: 0 }];
const store = new MemoryStore();
const server = createGameServer(content, world, null, store);
beforeAll(async () => {
  const hero = createCharacter(content, { id: "k", name: "Kelly", creature: "cendrel" });
  Object.assign(hero, { level: 3, hp: 30, quests: { batisse: { step: 2, done: true }, points: { step: 0, done: true } } });
  await store.create({ id: "k", name: "Kelly", passwordHash: await hashPassword(SECRET), tokenHash: null, hero, x: start.x, y: start.y, autoJoin: false });
  await server.listen(25700);
});
afterAll(async () => { await server.gracefullyShutdown(false); });
test("centre débloqué, voyage en capsule, chasse, et réveil dans la forêt après une défaite", async () => {
  const { room, me, last, far, meet, play, hero, walk, go } = await enter(25700, "Kelly", content, world);

  // Personne ne sait encore se servir de la capsule, et Ormeau est loin.
  room.send("travel", "soin");
  room.send("quest", { id: "foret", action: "accept" });
  await wait(200);
  expect(far(start)).toBeLessThan(0.5);
  expect(hero().quests.foret).toBeUndefined();
  Object.assign(npc("ormeau"), start);
  room.send("quest", { id: "foret", action: "accept" });
  await until(() => hero().quests.foret !== undefined, "quête de la forêt");
  // Le bassin est à l'intérieur : dehors, se soigner ne fait rien.
  room.send("heal", null);
  await wait(100);
  expect(hero().centers).toEqual([]);
  await go("enter", "soin-foret");
  room.send("heal", null);
  await wait(100);
  expect(hero().centers).toEqual([]);
  await walk({ x: 7, y: 4.5 });
  room.send("heal", null);
  await until(() => hero().centers.includes("soin-foret"), "centre débloqué");
  expect(hero().hp).toBe(60);
  await walk({ x: 7, y: 8.3 });
  await go("exit");
  await walk(start, 0.3);
  Object.assign(npc("leuchanceu"), start);
  room.send("quest", { id: "foret", action: "finish" });
  room.send("quest", { id: "capsule", action: "accept" });
  await until(() => hero().quests.capsule !== undefined, "quête de la capsule");
  // Trop loin de la capsule, puis à côté. Une destination inconnue ne fait rien.
  Object.assign(building("capsule-foret"), { x: start.x + 20 });
  room.send("travel", "soin");
  await wait(150);
  expect(far(start)).toBeLessThan(0.5);
  Object.assign(building("capsule-foret"), { x: start.x - 1, y: start.y - 1.5 });
  room.send("travel", "lune");
  room.send("travel", "soin");
  await until(() => far(doorOf(building("capsule-village"))) < 3.5, "arrivée au village");
  expect(hero().quests.capsule!.step).toBe(1);
  Object.assign(npc("ormeau"), { x: me().x, y: me().y });
  room.send("quest", { id: "capsule", action: "finish" });
  room.send("quest", { id: "especes", action: "accept" });
  await until(() => hero().quests.especes !== undefined, "chasse acceptée");
  room.send("travel", "soin-foret");
  await until(() => far(start) < 3.5, "retour en forêt");

  // Première rencontre : abandon, donc réveil au centre de la forêt. Deuxième : victoire, qui compte pour la chasse.
  await meet();
  room.send("fight", { type: "leave" });
  await until(() => last()!.outcome !== undefined && me().fight === "", "abandon");
  await until(() => far(start) < 3, "réveil au centre de la forêt");
  expect(hero().quests.especes!.seen ?? []).toEqual([]);
  await meet();
  expect(await play()).toMatchObject({ won: true });
  await until(() => hero().quests.especes!.seen?.length === 1, "espèce comptée");
  expect(hero().quests.especes!.seen).toEqual(["suiflore"]);
  await room.leave();
  await wait(100);
  expect((await store.byName("Kelly"))!.hero).toMatchObject({ centers: ["soin-foret"], quests: { capsule: { done: true }, especes: { seen: ["suiflore"], done: false } } });
}, 60_000);
