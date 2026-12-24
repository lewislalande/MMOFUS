import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadInteriors, loadWorld } from "@mmo/content";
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
// La boutique et le temple ouvrent aussi sur cette zone.
for (const id of ["marchand", "temple"]) { const b = world.buildings.find((x) => x.id === id)!; Object.assign(b, { x: middle.x - b.w / 2, y: middle.y - 0.5 - b.h }); }
const rooms = loadInteriors(content, world);
const store = new MemoryStore();
const server = createGameServer(content, world, null, store);
beforeAll(async () => { await server.listen(25690); });
afterAll(async () => { await server.gracefullyShutdown(false); });
const STEP = 60;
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

  const me = () => view().players.get(room.sessionId)!;
  let seq = 0;
  const walk = async (to: { x: number; y: number }, done: () => boolean) => {
    for (let i = 0; i < 400 && !done(); i++) {
      const d = { x: to.x - me().x, y: to.y - me().y }, l = Math.hypot(d.x, d.y) || 1;
      room.send("move", { seq: ++seq, ...(l < 0.3 ? { x: i % 2 ? 1 : -1, y: 0 } : { x: d.x / l, y: d.y / l }) });
      await wait(STEP);
    }
    if (!done()) throw new Error(`Bloqué en ${me().x}, ${me().y} vers ${to.x}, ${to.y} (${me().place}, combat ${me().fight})`);
  };
  const near = (to: { x: number; y: number }) => () => Math.hypot(to.x - me().x, to.y - me().y) < 0.5;
  const visit = async (id: string) => { room.send("enter", id); await until(() => me().place !== "", `entrée dans ${id}`); };
  const leave = async (id: string) => { const out = doorOf(rooms[id]!.world.buildings.find((b) => b.kind === "exit")!); await walk(out, near(out)); room.send("exit", null); await until(() => me().place === "", `sortie de ${id}`); };

  // Sans la quête, la porte reste close ; et on ne rend pas une quête pas faite.
  room.send("enter", house.id);
  room.send("quest", { id: "batisse", action: "finish" });
  await wait(200);
  expect(me().place).toBe("");
  room.send("quest", { id: "batisse", action: "accept" });
  await until(() => hero.quests.batisse !== undefined, "quête acceptée");

  await visit(house.id);
  expect(me().place).toMatch(/^batisse\/abandonne\/./);
  // Dans la première salle, on attend d'être blessé, pour pouvoir boire une potion ensuite.
  for (const step of [1, 2]) {
    fight = null;
    // La seconde pièce est fermée tant que la première n'est pas vide.
    await until(() => view().places.get(me().place)?.cleared === (step === 1 ? "" : "salle-1"), "passage à jour");
    await walk(rooms.batisse!.world.groups[step - 1]!, () => last() !== null);
    expect(last()).toMatchObject({ fresh: true, tutorial: true });
    expect(last()!.remainingMs).toBeGreaterThan(300_000);
    // La bâtisse est privée : le combat n'existe pas dehors.
    await until(() => view().fights.size === 1, "combat affiché");
    expect([...view().fights.values()].map((f) => f.place)).toEqual([me().place]);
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
  await leave("batisse");
  // De retour dans la bâtisse, tout est vide et ouvert.
  await visit(house.id);
  await until(() => view().places.get(me().place)?.cleared === "salle-1,salle-2", "bâtisse vide");
  expect([...view().groups.values()].some((g) => g.place === me().place)).toBe(false);
  await leave("batisse");
  room.send("quest", { id: "batisse", action: "finish" });
  room.send("quest", { id: "batisse", action: "finish" });
  await until(() => hero.quests.batisse!.done, "récompense");
  await wait(100);
  expect(hero.level).toBe(2);

  room.send("quest", { id: "points", action: "accept" });
  // Trop de points d'un coup, ou une demande étrange : rien ne bouge.
  for (const bad of [{ vitality: 5 }, { vitality: -1, power: 2 }, { toString: 1 }, { power: 0.5 }, "vitality", null]) room.send("spend", bad as never);
  room.send("spend", { vitality: 3 });
  room.send("learn", "ronces");
  room.send("learn", "voile-cendre");
  room.send("improve", "tison");
  await until(() => hero.stats.vitality === 3 && hero.known.length === 4, "points dépensés");
  await wait(100);
  expect(hero.ranks).toEqual({});
  room.send("quest", { id: "points", action: "finish" });
  await until(() => hero.quests.points?.done === true, "deuxième récompense");
  // Pièces : 2 + 4 dans les salles, 10 par quête. La marchande est dans sa boutique.
  expect(hero.coins).toBe(26);
  room.send("buy", "potion");
  await wait(150);
  expect(hero.coins).toBe(26);
  await visit("marchand");
  await walk({ x: 7, y: 5.6 }, near({ x: 7, y: 5.6 }));
  for (let i = 0; i < 4; i++) room.send("buy", "potion");
  await until(() => hero.items.potion === 2, "potions achetées");
  await wait(100);
  expect(hero).toMatchObject({ coins: 6, items: { potion: 2 } });
  const hurt = hero.hp;
  room.send("use", "potion");
  await until(() => hero.items.potion === 1, "potion bue");
  expect(hero.hp).toBeGreaterThan(hurt);
  // Les points se reprennent à l'autel, pas ailleurs.
  room.send("respec", null);
  await wait(150);
  expect(hero.stats.vitality).toBe(3);
  await leave("boutique");
  await visit("temple");
  const altar = doorOf(rooms.temple!.world.buildings.find((b) => b.kind === "altar")!);
  await walk(altar, near(altar));
  room.send("respec", null);
  await until(() => hero.stats.vitality === 0, "points repris");
  room.send("spend", { power: 1 });
  await until(() => hero.stats.power === 1, "point redépensé");
  await room.leave();
  await wait(100);
  expect((await store.byName("Kelly"))!.hero).toMatchObject({ level: 2, known: ["tison", "brasier", "souffle-ardent"], quests: { points: { done: true } } });
}, 60_000);
