import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadWorld } from "@mmo/content";
import { doorOf } from "@mmo/game-core";
import type { Character, CombatState } from "@mmo/game-core";
import { WORLD_ROOM } from "@mmo/protocol";
import type { FightUpdate, WorldView } from "@mmo/protocol";
import { afterAll, beforeAll, expect, test } from "vitest";
import { rusher } from "../../../tools/bots.ts";
import { createGameServer } from "../src/app.ts";
import { MemoryStore } from "../src/store.ts";

// Monde de test : le sage, la bâtisse et le temple à portée du point d'arrivée.
const content = loadContent();
// Monstres fragiles : la victoire ne dépend pas du hasard.
content.monsters["jeune-epineux"]!.hp = content.monsters["jeune-crapierre"]!.hp = 6;
const world = loadWorld(content);
const house = world.buildings.find((b) => b.kind === "abandoned")!;
world.spawn = doorOf(house);
// On arrive au hasard jusqu'à 2 tuiles autour et en dessous : tout est centré sur cette zone, pour rester à portée.
house.h += 1;
const middle = doorOf(house);
Object.assign(world.npcs[0]!, middle);
const shop = world.npcs.find((n) => n.sells)!;
const store = new MemoryStore();
const server = createGameServer(content, world, null, store);
beforeAll(async () => { await server.listen(25690); });
afterAll(async () => { await server.gracefullyShutdown(false); });
const wait = (ms: number) => new Promise((d) => setTimeout(d, ms));
async function until(ok: () => boolean, what: string) {
  for (let i = 0; i < 300; i++) { if (ok()) return; await wait(20); }
  throw new Error(`Délai dépassé : ${what}`);
}

test("du sage au niveau 2 : quête, deux salles privées, récompense, points", async () => {
  const room: Room = await new Client("http://localhost:25690").joinOrCreate(WORLD_ROOM, { mode: "create", name: "Kelly", password: "secret-de-test", creature: "cendrel" });
  let hero!: Character, fight: FightUpdate | null = null, updates = 0;
  room.onMessage("hero", (h: Character) => { hero = h; });
  room.onMessage("fight", (f: FightUpdate) => { fight = f; updates++; });
  room.onMessage("refused", () => {});
  room.onMessage("welcome", () => {});
  const view = () => room.state as unknown as WorldView;
  const last = () => fight as FightUpdate | null;
  await until(() => hero !== undefined && view().players?.size === 1, "entrée");

  // Sans la quête, la porte reste close ; et on ne rend pas une quête pas faite.
  room.send("enter", house.id);
  room.send("quest", { id: "batisse", action: "finish" });
  await wait(200);
  expect(last()).toBeNull();
  room.send("quest", { id: "batisse", action: "accept" });
  await until(() => hero.quests.batisse !== undefined, "quête acceptée");

  // Dans la première salle, on attend d'être blessé, pour pouvoir boire une potion ensuite.
  for (const step of [1, 2]) {
    fight = null;
    room.send("enter", house.id);
    await until(() => last() !== null, "salle ouverte");
    expect(last()).toMatchObject({ fresh: true, tutorial: true });
    expect(last()!.remainingMs).toBeGreaterThan(300_000);
    // Une salle de quête est privée : aucune aura dans le monde.
    expect(view().fights.size).toBe(0);
    room.send("fight", { type: "ready" });
    for (let i = 0; i < 80 && !last()!.outcome; i++) {
      await until(() => last()!.outcome !== undefined || (last()!.state.phase === "active" && last()!.state.order[last()!.state.turnIndex] === last()!.you), "mon tour");
      const u = last()!;
      if (u.outcome) break;
      const s: CombatState = structuredClone({ ...u.state, arena: content.arenas[u.state.arena]!, rng: 0 });
      const before = updates;
      room.send("fight", { type: "act", action: step === 1 && s.units.find((x) => x.id === u.you)!.hp === 50 ? { type: "endTurn" } : rusher(s, content) });
      await until(() => updates > before, "réponse");
    }
    expect(last()!.outcome).toMatchObject({ won: true });
    await until(() => hero.quests.batisse!.step === step, "salle comptée");
  }
  fight = null;
  room.send("enter", house.id);
  await wait(200);
  expect(last()).toBeNull();
  room.send("quest", { id: "batisse", action: "finish" });
  room.send("quest", { id: "batisse", action: "finish" });
  await until(() => hero.quests.batisse!.done, "récompense");
  await wait(100);
  expect(hero.level).toBe(2);

  room.send("quest", { id: "points", action: "accept" });
  for (let i = 0; i < 5; i++) room.send("spend", "vitality");
  room.send("learn", "ronces");
  room.send("learn", "voile-cendre");
  room.send("improve", "tison");
  await until(() => hero.stats.vitality === 3 && hero.known.length === 4, "points dépensés");
  await wait(100);
  expect(hero.ranks).toEqual({});
  room.send("quest", { id: "points", action: "finish" });
  await until(() => hero.quests.points?.done === true, "deuxième récompense");
  // Pièces : 2 + 4 dans les salles, 10 par quête. La marchande est trop loin, puis à côté.
  expect(hero.coins).toBe(26);
  room.send("buy", "potion");
  await wait(150);
  expect(hero.coins).toBe(26);
  Object.assign(shop, middle);
  for (let i = 0; i < 4; i++) room.send("buy", "potion");
  await until(() => hero.items.potion === 2, "potions achetées");
  await wait(100);
  expect(hero).toMatchObject({ coins: 6, items: { potion: 2 } });
  const hurt = hero.hp;
  room.send("use", "potion");
  await until(() => hero.items.potion === 1, "potion bue");
  expect(hero.hp).toBeGreaterThan(hurt);
  // Le temple est trop loin d'ici : les points ne sont pas rendus.
  room.send("respec", null);
  await wait(150);
  expect(hero.stats.vitality).toBe(3);
  await room.leave();
  await wait(100);
  expect((await store.byName("Kelly"))!.hero).toMatchObject({ level: 2, known: ["tison", "brasier", "souffle-ardent", "voile-cendre"], quests: { points: { done: true } } });
}, 60_000);
