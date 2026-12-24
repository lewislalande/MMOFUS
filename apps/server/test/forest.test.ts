import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadWorld } from "@mmo/content";
import { createCharacter, currentUnit, doorOf } from "@mmo/game-core";
import type { Character, CombatState } from "@mmo/game-core";
import { WORLD_ROOM } from "@mmo/protocol";
import type { FightUpdate, WorldView } from "@mmo/protocol";
import { afterAll, beforeAll, expect, test } from "vitest";
import { rusher } from "../../../tools/bots.ts";
import { createGameServer } from "../src/app.ts";
import { hashPassword } from "../src/auth.ts";
import { MemoryStore } from "../src/store.ts";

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
  await store.create({ id: "k", name: "Kelly", passwordHash: await hashPassword("secret-de-test"), tokenHash: null, hero, x: start.x, y: start.y, autoJoin: false });
  await server.listen(25700);
});
afterAll(async () => { await server.gracefullyShutdown(false); });
const wait = (ms: number) => new Promise((d) => setTimeout(d, ms));
async function until(ok: () => boolean, what: string) {
  for (let i = 0; i < 300; i++) { if (ok()) return; await wait(20); }
  throw new Error(`Délai dépassé : ${what}`);
}

test("centre débloqué, voyage en capsule, chasse, et réveil dans la forêt après une défaite", async () => {
  const room: Room = await new Client("http://localhost:25700").joinOrCreate(WORLD_ROOM, { mode: "login", name: "Kelly", password: "secret-de-test" });
  let hero!: Character, fight: FightUpdate | null = null, updates = 0, seq = 0;
  room.onMessage("hero", (h: Character) => { hero = h; });
  room.onMessage("fight", (f: FightUpdate) => { fight = f; updates++; });
  for (const quiet of ["refused", "welcome", "notice", "fightLeft"]) room.onMessage(quiet, () => {});
  const last = () => fight as FightUpdate | null;
  const me = () => (room.state as unknown as WorldView).players.get(room.sessionId)!;
  const far = (p: { x: number; y: number }) => Math.hypot(me().x - p.x, me().y - p.y);
  await until(() => hero !== undefined && me() !== undefined, "entrée");

  // Personne ne sait encore se servir de la capsule, et Ormeau est loin.
  room.send("travel", "soin");
  room.send("quest", { id: "foret", action: "accept" });
  await wait(200);
  expect(far(start)).toBeLessThan(0.5);
  expect(hero.quests.foret).toBeUndefined();
  Object.assign(npc("ormeau"), start);
  room.send("quest", { id: "foret", action: "accept" });
  await until(() => hero.quests.foret !== undefined, "quête de la forêt");
  room.send("heal", null);
  await until(() => hero.centers.includes("soin-foret"), "centre débloqué");
  expect(hero.hp).toBe(60);
  Object.assign(npc("leuchanceu"), start);
  room.send("quest", { id: "foret", action: "finish" });
  room.send("quest", { id: "capsule", action: "accept" });
  await until(() => hero.quests.capsule !== undefined, "quête de la capsule");
  // Trop loin de la capsule, puis à côté. Une destination inconnue ne fait rien.
  Object.assign(building("capsule-foret"), { x: start.x + 20 });
  room.send("travel", "soin");
  await wait(150);
  expect(far(start)).toBeLessThan(0.5);
  Object.assign(building("capsule-foret"), { x: start.x - 1, y: start.y - 1.5 });
  room.send("travel", "lune");
  room.send("travel", "soin");
  await until(() => far(doorOf(building("capsule-village"))) < 3.5, "arrivée au village");
  expect(hero.quests.capsule!.step).toBe(1);
  Object.assign(npc("ormeau"), { x: me().x, y: me().y });
  room.send("quest", { id: "capsule", action: "finish" });
  room.send("quest", { id: "especes", action: "accept" });
  await until(() => hero.quests.especes !== undefined, "chasse acceptée");
  room.send("travel", "soin-foret");
  await until(() => far(start) < 3.5, "retour en forêt");

  // Première rencontre : abandon, donc réveil au centre de la forêt. Deuxième : victoire, qui compte pour la chasse.
  const meet = async () => {
    fight = null;
    for (let i = 0; i < 400 && !last(); i++) {
      const g = world.groups[0]!, d = { x: g.x - me().x, y: g.y - me().y }, l = Math.hypot(d.x, d.y);
      // Arrivé pendant la protection de 3 secondes : on piétine, car seul un joueur qui bouge lance un combat.
      room.send("move", { seq: ++seq, ...(l < 0.4 ? { x: i % 2 ? 1 : -1, y: 0 } : { x: d.x / l, y: d.y / l }) });
      await wait(40);
    }
    expect(last()).not.toBeNull();
    room.send("fight", { type: "ready" });
    await until(() => last()!.state.phase === "active", "début");
  };
  await meet();
  room.send("fight", { type: "leave" });
  await until(() => last()!.outcome !== undefined && me().fight === "", "abandon");
  await until(() => far(start) < 3, "réveil au centre de la forêt");
  expect(hero.quests.especes!.seen ?? []).toEqual([]);
  await meet();
  for (let i = 0; i < 60 && !last()!.outcome; i++) {
    await until(() => last()!.outcome !== undefined || last()!.state.order[last()!.state.turnIndex] === last()!.you, "mon tour");
    if (last()!.outcome) break;
    const u = last()!, s: CombatState = structuredClone({ ...u.state, arena: content.arenas[u.state.arena]!, rng: 0 });
    expect(currentUnit(s)!.id).toBe(u.you);
    const before = updates;
    room.send("fight", { type: "act", action: rusher(s, content) });
    await until(() => updates > before, "réponse");
  }
  expect(last()!.outcome).toMatchObject({ won: true });
  await until(() => hero.quests.especes!.seen?.length === 1, "espèce comptée");
  expect(hero.quests.especes!.seen).toEqual(["suiflore"]);
  await room.leave();
  await wait(100);
  expect((await store.byName("Kelly"))!.hero).toMatchObject({ centers: ["soin-foret"], quests: { capsule: { done: true }, especes: { seen: ["suiflore"], done: false } } });
}, 60_000);
