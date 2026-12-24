import { loadContent, loadInteriors, loadWorld } from "@mmo/content";
import { characterStats, createCharacter, doorOf } from "@mmo/game-core";
import type { WorldView } from "@mmo/protocol";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";
import { hashPassword } from "../src/auth.ts";
import { MemoryStore } from "../src/store.ts";
import { enter, SECRET, until, wait } from "./player.ts";

const content = loadContent();
for (const m of ["ecloson-coquille", "ecloson-cracheur", "ecloson-couveur", "veilleur"]) { content.monsters[m]!.hp = 1; content.monsters[m]!.perPlayer!.hp = 1; }
for (const e of Object.values(content.encounters)) if (e.id.startsWith("couveuse")) e.level = 1;
const world = loadWorld(content), interiors = loadInteriors(content, world);
const inside = interiors.couveuse!.world;
const door = doorOf(world.buildings.find((b) => b.id === "couveuse")!);
const store = new MemoryStore();
const server = createGameServer(content, world, null, store, interiors);
const add = async (name: string, quests: string[]) => {
  const hero = createCharacter(content, { id: name, name, creature: "cendrel" });
  Object.assign(hero, { level: 10, hp: 90, quests: Object.fromEntries(content.quests.filter((q) => q.id !== "couveuse").map((q) => [q.id, { step: 0, done: true }])) });
  for (const q of quests) hero.quests[q] = { step: 0, done: false };
  await store.create({ id: name, name, passwordHash: await hashPassword(SECRET), tokenHash: null, hero, x: door.x, y: door.y, autoJoin: false });
};
beforeAll(async () => { for (const n of ["Kelly", "Magz", "Solo"]) await add(n, ["couveuse"]); await add("Curieux", []); await server.listen(25720); });
afterAll(async () => { await server.gracefullyShutdown(false); });
/** Contourne la colonne du vestibule. */
const AROUND = [{ x: 9.5, y: 52 }, { x: 7, y: 50.5 }, { x: 7, y: 46.4 }];
const join = (name: string) => enter(25720, name, content, world);
const view = (p: Awaited<ReturnType<typeof join>>) => p.room.state as unknown as WorldView;

test("la porte est scellée sans la quête, et chaque groupe a sa propre copie", async () => {
  const [kelly, magz, solo, nosy] = [await join("Kelly"), await join("Magz"), await join("Solo"), await join("Curieux")];
  nosy.room.send("enter", "couveuse");
  await wait(150);
  expect(nosy.me().place).toBe("");
  // Kelly entre seule, puis invite Magz : il la rejoint dans la même copie.
  await kelly.go("enter", "couveuse");
  kelly.room.send("invite", magz.me().id);
  await wait(150);
  magz.room.send("answer", { from: kelly.me().id, accept: true });
  await until(() => magz.me().party !== "", "groupe formé");
  await magz.go("enter", "couveuse");
  await solo.go("enter", "couveuse");
  expect(magz.me().place).toBe(kelly.me().place);
  expect(solo.me().place).not.toBe(kelly.me().place);

  // Première salle : le passage est fermé, on ne le traverse pas.
  const gate = { x: 9.5, y: 41 };
  await expect(solo.walk({ x: 3, y: 47 }).then(() => solo.walk({ x: 6.5, y: 44 })).then(() => solo.walk(gate))).rejects.toThrow();
  expect(solo.me().y).toBeGreaterThan(43);

  // Une défaite ramène à l'entrée du donjon, sans rien perdre.
  for (const at of AROUND) await magz.walk(at);
  await magz.meet(inside.groups[0]);
  expect(magz.last()!.state.units.filter((u) => u.side === "monsters")).toHaveLength(4);
  magz.room.send("fight", { type: "leave" });
  await until(() => magz.me().fight === "" && Math.hypot(magz.me().x - inside.spawn.x, magz.me().y - inside.spawn.y) < 1.5, "réveil à l'entrée");
  expect(magz.me().place).toBe(kelly.me().place);

  // Victoire : le groupe ne revient pas, le passage s'ouvre pour les deux joueurs, pas pour l'autre copie.
  for (const at of AROUND) await magz.walk(at);
  await wait(3200);
  await magz.meet(inside.groups[0]);
  expect(await magz.play()).toMatchObject({ won: true });
  await until(() => view(kelly).places.get(kelly.me().place)!.cleared === "salle-1", "passage ouvert");
  expect(view(solo).places.get(solo.me().place)!.cleared).toBe("");
  expect(magz.hero().quests.couveuse!.seen).toEqual(["couveuse-1"]);
  expect(kelly.hero().quests.couveuse!.seen ?? []).toEqual([]);
  const y = magz.me().y;
  await magz.walk({ x: 9.5, y: 43.5 });
  await magz.walk({ x: 9.5, y: 40.8 });
  expect(magz.me().y).toBeLessThan(y);

  // Quitter la partie : on se retrouve devant la porte, dehors.
  for (const p of [kelly, magz, solo, nosy]) await p.room.leave();
  await wait(150);
  const saved = (await store.byName("Magz"))!;
  expect(Math.hypot(saved.x - door.x, saved.y - door.y)).toBeLessThan(0.1);
}, 90_000);

test("le donjon entier, seul, jusqu'au titre", async () => {
  const p = await join("Solo");
  // Même serveur, même copie qu'avant : on reprend où l'on était.
  if (p.me().place === "") await p.go("enter", "couveuse");
  const via = [AROUND, [{ x: 9.5, y: 43.5 }, { x: 9.5, y: 41 }], [{ x: 9.5, y: 30.5 }], [{ x: 9.5, y: 17.5 }, { x: 13, y: 16 }]];
  for (let i = 0; i < 4; i++) {
    for (const at of via[i]!) await p.walk(at);
    if (i === 3) {
      p.room.send("heal", null);
      await until(() => p.hero().hp === characterStats(p.hero(), content).maxHp, "nid tiède");
      await p.walk({ x: 9.5, y: 14 });
    }
    await wait(3100);
    await p.meet(inside.groups[i]);
    expect(await p.play()).toMatchObject({ won: true });
  }
  expect(p.hero().quests.couveuse!.seen).toHaveLength(4);
  // Le Veilleur laisse toujours une gemme à qui porte le bracelet ; ici, pas de bracelet.
  expect(p.hero().gems).toEqual({});
  // Tout est vide : la sortie du fond mène dehors.
  await p.walk({ x: 9.5, y: 1.7 });
  await p.go("exit");
  expect(p.me().place).toBe("");
  Object.assign(world.npcs.find((n) => n.id === "ormeau")!, { x: p.me().x, y: p.me().y });
  p.room.send("quest", { id: "couveuse", action: "finish" });
  await until(() => p.me().title === "Veilleur de la Couveuse", "titre");
  expect(p.hero().gems).toEqual({ "vitalite-2": 1 });
  await p.room.leave();
}, 120_000);
