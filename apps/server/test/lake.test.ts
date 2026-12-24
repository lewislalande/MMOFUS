import { loadContent, loadWorld } from "@mmo/content";
import { characterStats, createCharacter, doorOf } from "@mmo/game-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";
import { hashPassword } from "../src/auth.ts";
import { MemoryStore } from "../src/store.ts";
import { enter, SECRET, until, wait } from "./player.ts";

// Le vrai monde, avec le voleur en double, presque battu, près du centre du lac. Il laisse toujours une gemme.
const content = loadContent();
content.monsters.herombre!.hp = 1;
content.encounters["voleur-lac"]!.gems!.chance = 1;
const world = loadWorld(content);
const start = doorOf(world.buildings.find((b) => b.id === "soin-lac")!);
world.groups = [{ id: "a", encounter: "voleur-lac", x: start.x + 6, y: start.y + 2, radius: 0 }, { id: "b", encounter: "voleur-lac", x: start.x + 2, y: start.y + 3.4, radius: 0 }];
Object.assign(world.npcs.find((n) => n.id === "leuchatteu")!, start);
const store = new MemoryStore();
const server = createGameServer(content, world, null, store);
beforeAll(async () => {
  const hero = createCharacter(content, { id: "k", name: "Kelly", creature: "cendrel" });
  const done = (id: string) => [id, { step: 0, done: true }];
  Object.assign(hero, { level: 5, hp: 60, quests: Object.fromEntries(["batisse", "points", "foret", "capsule", "especes", "gardien", "lac"].map(done)) });
  await store.create({ id: "k", name: "Kelly", passwordHash: await hashPassword(SECRET), tokenHash: null, hero, x: start.x, y: start.y, autoJoin: false });
  await server.listen(25710);
});
afterAll(async () => { await server.gracefullyShutdown(false); });

test("le voleur battu rend l'écrin, le bracelet se gagne, puis se garnit", async () => {
  const { room, far, meet, play, hero } = await enter(25710, "Kelly", content, world);
  // Pas encore de bracelet : ces demandes ne font rien.
  room.send("setGem", "vitalite");
  room.send("takeGem", 0);
  room.send("quest", { id: "vol", action: "accept" });
  await until(() => hero().quests.vol !== undefined, "quête acceptée");
  expect(hero()).toMatchObject({ gems: {}, bracelet: null });
  await meet();
  expect(await play()).toMatchObject({ won: true, loot: ["Écrin volé"] });
  await until(() => hero().quests.vol!.step === 1, "écrin repris");
  // Revient parler à Leuchatteu.
  let seq = 10_000;
  for (let i = 0; i < 200 && far(start) > 1; i++) { room.send("move", { seq: ++seq, x: -6, y: -2 }); await wait(40); }
  room.send("quest", { id: "vol", action: "finish" });
  await until(() => hero().bracelet !== null, "bracelet reçu");
  await room.leave();
  await wait(100);
  expect((await store.byName("Kelly"))!.hero).toMatchObject({ bracelet: [], quests: { vol: { done: true } } });
}, 60_000);

test("gemme gagnée sur un gardien, sertie, sauvegardée, puis retirée", async () => {
  const hero = createCharacter(content, { id: "o", name: "Ondil", creature: "ondil" });
  Object.assign(hero, { bracelet: [], gems: { vitalite: 1 } });
  await store.create({ id: "o", name: "Ondil", passwordHash: await hashPassword(SECRET), tokenHash: null, hero: structuredClone(hero), x: start.x, y: start.y, autoJoin: false });
  const p = await enter(25710, "Ondil", content, world);
  p.room.send("setGem", "vitalite");
  await until(() => p.hero().bracelet?.length === 1, "gemme sertie");
  expect(p.hero().gems).toEqual({});
  expect(characterStats(p.hero(), content).maxHp).toBe(characterStats(hero, content).maxHp + 3);
  p.room.send("takeGem", "0");
  p.room.send("setGem", 12);
  await wait(150);
  expect(p.hero().bracelet).toEqual(["vitalite"]);
  // Une victoire sur le gardien, sans quête : une gemme, annoncée et rangée dans le sac.
  await p.meet(1);
  const { won, loot } = await p.play();
  expect(won).toBe(true);
  await until(() => Object.keys(p.hero().gems).length === 1, "gemme reçue");
  expect(loot).toEqual(Object.keys(p.hero().gems).map((id) => content.gems[id]!.name));
  await p.room.leave();
  await wait(100);
  expect((await store.byName("Ondil"))!.hero.bracelet).toEqual(["vitalite"]);
  const again = await enter(25710, "Ondil", content, world);
  again.room.send("takeGem", 0);
  await until(() => again.hero().bracelet?.length === 0, "gemme retirée");
  expect(again.hero().gems).toMatchObject({ vitalite: 1 });
  await again.room.leave();
}, 60_000);

test("table de sertissage : il faut être à côté, connaître la leçon et avoir les minerais", async () => {
  const hero = createCharacter(content, { id: "f", name: "Frondin", creature: "frondin" });
  const ores = { fer: 1, cuivre: 1, quartz: 1, cristal: 1 };
  Object.assign(hero, { bracelet: ["vitalite"], ores, quests: { sertir: { step: 0, done: true } } });
  await store.create({ id: "f", name: "Frondin", passwordHash: await hashPassword(SECRET), tokenHash: null, hero, x: start.x, y: start.y, autoJoin: false });
  const p = await enter(25710, "Frondin", content, world);
  p.room.send("upgrade", "vitalite");
  await wait(150);
  expect(p.hero().bracelet).toEqual(["vitalite"]);
  const table = world.buildings.find((b) => b.kind === "bench")!;
  Object.assign(table, { x: start.x - table.w / 2, y: start.y - 0.5 - table.h });
  p.room.send("upgrade", "vitalite");
  await until(() => p.hero().bracelet![0] === "vitalite-2", "gemme améliorée");
  expect(p.hero().ores).toEqual({});
  p.room.send("upgrade", "vitalite-2");
  p.room.send("upgrade", { id: "vitalite" });
  await wait(150);
  await p.room.leave();
  await wait(100);
  expect((await store.byName("Frondin"))!.hero).toMatchObject({ bracelet: ["vitalite-2"], ores: {} });
});

test("statue : la grotte doit être nettoyée, puis le talent se choisit et se change", async () => {
  const hero = createCharacter(content, { id: "a", name: "Ammon", creature: "ammon" });
  const make = async (name: string, seen: string[]) => {
    const h = { ...structuredClone(hero), id: name, name };
    h.quests.talent = { step: 0, done: false, seen };
    await store.create({ id: name, name, passwordHash: await hashPassword(SECRET), tokenHash: null, hero: h, x: start.x, y: start.y, autoJoin: false });
    return enter(25710, name, content, world);
  };
  const statue = world.buildings.find((b) => b.kind === "statue")!;
  const far = await make("Loin", ["accueil-volcan", "gardien-volcan"]);
  far.room.send("pray", "carapace");
  await wait(150);
  expect(far.hero().talent).toBeNull();
  Object.assign(statue, { x: start.x - statue.w / 2, y: start.y - 0.5 - statue.h });
  far.room.send("pray", "epines");
  far.room.send("pray", 3);
  far.room.send("pray", "carapace");
  await until(() => far.hero().talent === "carapace", "talent choisi");
  far.room.send("pray", "ancrage");
  await until(() => far.hero().talent === "ancrage", "talent changé");
  await far.room.leave();
  await wait(100);
  expect((await store.byName("Loin"))!.hero.talent).toBe("ancrage");
  const early = await make("Presse", ["accueil-volcan"]);
  early.room.send("pray", "carapace");
  await wait(150);
  expect(early.hero().talent).toBeNull();
  await early.room.leave();
});
