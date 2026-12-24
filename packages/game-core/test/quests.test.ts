import {
  acceptQuest, characterStats, clearRoom, createCharacter, currentQuest, equipSpells, finishQuest, improveSpell, learnSpell, nextRoom,
  previewCast, canPray, canTravel, canUpgrade, chooseTalent, gatherOres, questLoot, questProgress, recordTravel, recordWin, repairCharacter, resetPoints, skillPoints, spendStat, spendStats, statPoints, upgradeGem,
} from "@mmo/game-core";
import type { Character } from "@mmo/game-core";
import { expect, test } from "vitest";
import { content, duel, hero } from "./helpers.ts";

const fresh = () => createCharacter(content, { id: "a", name: "A", creature: "cendrel" });

test("les deux premières quêtes, du sage au niveau 2 puis aux points", () => {
  const c = fresh();
  expect(currentQuest(c, content)).toMatchObject({ quest: { id: "batisse" }, status: "available" });
  expect(nextRoom(c, "abandonne", content)).toBeNull();
  expect(acceptQuest(c, "points", content)).toBe(false);
  expect(acceptQuest(c, "batisse", content)).toBe(true);
  expect(finishQuest(c, "batisse", content)).toBe(false);
  expect(nextRoom(c, "abandonne", content)).toEqual({ encounter: "batisse-1", index: 0, total: 2 });
  clearRoom(c, "abandonne", "batisse-2", content);
  expect(c.quests.batisse!.step).toBe(0);
  clearRoom(c, "abandonne", "batisse-1", content);
  clearRoom(c, "abandonne", "batisse-1", content);
  expect(c.quests.batisse!.step).toBe(1);
  clearRoom(c, "abandonne", "batisse-2", content);
  expect(currentQuest(c, content)!.status).toBe("ready");
  expect(finishQuest(c, "batisse", content)).toBe(true);
  expect(finishQuest(c, "batisse", content)).toBe(false);
  expect(c).toMatchObject({ level: 2, berries: 5 });
  acceptQuest(c, "points", content);
  expect(currentQuest(c, content)).toMatchObject({ quest: { id: "points" }, status: "active" });
  spendStat(c, "power", content);
  expect(currentQuest(c, content)!.status).toBe("active");
  improveSpell(c, "tison", content);
  expect(currentQuest(c, content)!.status).toBe("ready");
  finishQuest(c, "points", content);
  expect(currentQuest(c, content)).toMatchObject({ quest: { id: "foret" }, status: "available" });
});
test("on ne dépense pas plus de points qu'on n'en a, et le temple rend tout", () => {
  const c = { ...fresh(), level: 3 };
  expect([statPoints(c, content), skillPoints(c, content)]).toEqual([6, 2]);
  expect(spendStat(c, "constructor", content)).toBe(false);
  const before = structuredClone(c);
  for (const bad of [{ vitality: 99 }, { power: -1 }, { power: 1.5 }, { constructor: 1 }, {}, null, "power"]) expect(spendStats(c, bad, content)).toBe(false);
  expect(c).toEqual(before);
  for (let i = 0; i < 4; i++) spendStat(c, "vitality", content);
  spendStat(c, "resistance", content);
  expect(characterStats(c, content)).toMatchObject({ maxHp: 72, resistances: { feu: 11, eau: 1 } });
  expect(c.hp).toBe(62);
  // Ni un sort de monstre, ni celui d'une autre créature, ni un sort de niveau 4.
  for (const id of ["griffe-ronce", "ronces", "embrasement", "toString"]) expect(learnSpell(c, id, content)).toBe(false);
  expect(learnSpell(c, "tison", content)).toBe(false);
  expect(learnSpell(c, "voile-cendre", content)).toBe(true);
  expect(c.spells).toEqual(["tison", "brasier", "souffle-ardent", "voile-cendre"]);
  expect(improveSpell(c, "embrasement", content)).toBe(false);
  expect(improveSpell(c, "tison", content)).toBe(true);
  expect(improveSpell(c, "tison", content)).toBe(false);
  expect(equipSpells(c, ["voile-cendre", "tison"], content)).toBe(true);
  expect(equipSpells(c, ["embrasement"], content)).toBe(false);
  resetPoints(c, content);
  expect([statPoints(c, content), skillPoints(c, content)]).toEqual([6, 2]);
  expect(c.known).toEqual(content.creatures.cendrel!.starters);
  expect(c.spells).toContain("tison");
  expect(c.spells).toHaveLength(3);
  expect(c.hp).toBe(60);
});
test("un sort amélioré fait vraiment plus de dégâts", () => {
  const damage = (rank: number) => {
    const s = duel({ hero: { ...hero(), ranks: { tison: rank } } });
    return previewCast(s, content, "p1", "tison", { x: 7, y: 4 })![0]!;
  };
  expect(damage(1)).toMatchObject({ damageMin: 13, damageMax: 14 });
  expect(damage(3)).toMatchObject({ damageMin: 17, damageMax: 19 });
});
test("un ancien personnage perd les sorts des autres créatures, et leurs points lui sont rendus", () => {
  const old = {
    id: "x", name: "lewis", creature: "cendrel", level: 3, xp: 13, hp: 41, berries: 3, spells: ["tison", "source-vive", "ressac", "brasier"],
    known: ["tison", "brasier", "ressac", "rempart", "source-vive"], ranks: { "source-vive": 2, tison: 2 }, stats: { vitality: 0, power: 6, initiative: 0, resistance: 0 },
  } as unknown as Character;
  repairCharacter(old, content);
  expect(old).toMatchObject({ level: 3, xp: 13, hp: 41, known: ["tison", "brasier", "souffle-ardent"], spells: ["tison", "brasier", "souffle-ardent"], ranks: { tison: 2 }, stats: { power: 6 } });
  expect([statPoints(old, content), skillPoints(old, content)]).toEqual([0, 1]);
  const again = structuredClone(old);
  repairCharacter(again, content);
  expect(again).toEqual(old);
});
test("les sorts sans dégâts, soin ni bouclier ne s'améliorent pas", () => {
  const c = { ...createCharacter(content, { id: "a", name: "A", creature: "ammon" }), level: 5 };
  expect(learnSpell(c, "pierre-levee", content)).toBe(true);
  expect(improveSpell(c, "pierre-levee", content)).toBe(false);
  expect(improveSpell(c, "rempart", content)).toBe(true);
});

test("la suite de la forêt : centre, capsule, espèces, gardien", () => {
  const c = fresh();
  for (const id of ["batisse", "points"]) c.quests[id] = { step: 0, done: true };
  // Se battre avant d'avoir la quête ne compte pas.
  recordWin(c, "gardien-foret", content);
  expect(acceptQuest(c, "foret", content)).toBe(true);
  expect(canTravel(c, content)).toBe(false);
  expect(finishQuest(c, "foret", content)).toBe(false);
  c.centers.push("soin-foret");
  expect(finishQuest(c, "foret", content)).toBe(true);
  recordTravel(c, content);
  acceptQuest(c, "capsule", content);
  expect(canTravel(c, content)).toBe(true);
  expect(currentQuest(c, content)!.status).toBe("active");
  recordTravel(c, content);
  expect(finishQuest(c, "capsule", content)).toBe(true);
  acceptQuest(c, "especes", content);
  recordWin(c, "foret-duo", content);
  recordWin(c, "foret-duo", content);
  recordWin(c, "crapierre-seul", content);
  expect(questProgress(c, content)).toEqual({ done: 2, total: 4 });
  recordWin(c, "foret-braises", content);
  expect(finishQuest(c, "especes", content)).toBe(true);
  acceptQuest(c, "gardien", content);
  recordWin(c, "foret-braises", content);
  expect(currentQuest(c, content)!.status).toBe("active");
  recordWin(c, "gardien-foret", content);
  expect(finishQuest(c, "gardien", content)).toBe(true);
  expect(currentQuest(c, content)!.quest.id).toBe("lac");
  // Une fois apprises, les capsules restent utilisables.
  expect(canTravel(c, content)).toBe(true);
});

test("la suite du lac : centre, écrin volé, bracelet, écailles, première gemme", () => {
  const c = fresh();
  for (const id of ["batisse", "points", "foret", "capsule", "especes", "gardien"]) c.quests[id] = { step: 0, done: true };
  acceptQuest(c, "lac", content);
  c.centers.push("soin-lac");
  expect(finishQuest(c, "lac", content)).toBe(true);
  acceptQuest(c, "vol", content);
  expect(questLoot(c, content)).toEqual([]);
  recordWin(c, "voleur-lac", content);
  expect(questLoot(c, content)).toEqual(["Écrin volé"]);
  expect(c.bracelet).toBeNull();
  expect(finishQuest(c, "vol", content)).toBe(true);
  expect(c.bracelet).toEqual([]);
  expect(questLoot(c, content)).toEqual([]);
  acceptQuest(c, "ecailles", content);
  recordWin(c, "lac-joncs", content);
  expect(questLoot(c, content).sort()).toEqual(["Écaille de Joncaille", "Écaille de Vasille"]);
  recordWin(c, "clapotin-seul", content);
  expect(finishQuest(c, "ecailles", content)).toBe(true);
  expect(c.gems).toEqual({ vitalite: 1, puissance: 1 });
  expect(currentQuest(c, content)!.quest.id).toBe("montagne");
});

test("la suite de la montagne : minerais, cristal oublié, puis une gemme améliorée", () => {
  const c = fresh();
  for (const id of ["batisse", "points", "foret", "capsule", "especes", "gardien", "lac", "vol", "ecailles"]) c.quests[id] = { step: 0, done: true };
  Object.assign(c, { bracelet: ["puissance"], gems: { vitalite: 1 }, centers: ["soin-montagne"] });
  acceptQuest(c, "montagne", content);
  expect(finishQuest(c, "montagne", content)).toBe(true);
  const win = (encounter: string) => { recordWin(c, encounter, content); return gatherOres(c, encounter, content); };
  // Avant la leçon de Leucocu, on ne ramasse rien.
  expect(win("mont-duo")).toEqual([]);
  acceptQuest(c, "minerais", content);
  expect(win("mont-duo")).toEqual(["fer", "cuivre"]);
  expect(win("lac-duo")).toEqual([]);
  expect(questProgress(c, content)).toEqual({ done: 2, total: 3 });
  expect(win("givrelin-seul")).toEqual(["quartz"]);
  expect(finishQuest(c, "minerais", content)).toBe(true);
  acceptQuest(c, "cristal", content);
  expect(win("gardien-mine")).toEqual(["cristal"]);
  expect(finishQuest(c, "cristal", content)).toBe(true);
  // Les minerais restent au joueur, mais la table ne sert qu'une fois la leçon donnée.
  expect(c.ores).toEqual({ fer: 1, cuivre: 1, quartz: 1, cristal: 1 });
  expect([canUpgrade(c, content), upgradeGem(c, "vitalite", content)]).toEqual([false, false]);
  acceptQuest(c, "sertir", content);
  expect(finishQuest(c, "sertir", content)).toBe(false);
  expect(upgradeGem(c, "vitalite", content)).toBe(true);
  expect(c).toMatchObject({ gems: { "vitalite-2": 1 }, ores: {} });
  expect(finishQuest(c, "sertir", content)).toBe(true);
  expect(currentQuest(c, content)!.quest.id).toBe("volcan");
  // La table reste utilisable ensuite.
  expect(canUpgrade(c, content)).toBe(true);
});

test("la suite du volcan : deux combats, une prière, un talent qu'on peut changer", () => {
  const c = fresh();
  for (const q of content.quests) if (q.id !== "volcan" && q.id !== "talent") c.quests[q.id] = { step: 0, done: true };
  acceptQuest(c, "volcan", content);
  c.centers.push("soin-volcan");
  expect(finishQuest(c, "volcan", content)).toBe(true);
  acceptQuest(c, "talent", content);
  expect(chooseTalent(c, "sang-brulant", content)).toBe(false);
  recordWin(c, "volcan-trio", content);
  recordWin(c, "accueil-volcan", content);
  recordWin(c, "accueil-volcan", content);
  expect(questProgress(c, content)).toEqual({ done: 1, total: 2 });
  expect(canPray(c, content)).toBe(false);
  recordWin(c, "gardien-volcan", content);
  expect(canPray(c, content)).toBe(true);
  // Les combats gagnés ne suffisent pas : il faut choisir, et parmi les talents de son élément.
  expect(finishQuest(c, "talent", content)).toBe(false);
  for (const id of ["epines", "lune", "toString"]) expect(chooseTalent(c, id, content)).toBe(false);
  expect(chooseTalent(c, "sang-brulant", content)).toBe(true);
  expect(chooseTalent(c, "sang-brulant", content)).toBe(false);
  expect(finishQuest(c, "talent", content)).toBe(true);
  expect(currentQuest(c, content)).toBeNull();
  expect(chooseTalent(c, "braises-tenaces", content)).toBe(true);
  expect(c.talent).toBe("braises-tenaces");
});
