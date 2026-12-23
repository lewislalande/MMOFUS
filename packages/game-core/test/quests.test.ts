import {
  acceptQuest, characterStats, clearRoom, createCharacter, currentQuest, equipSpells, finishQuest, improveSpell, learnSpell, nextRoom,
  previewCast, repairCharacter, resetPoints, skillPoints, spendStat, statPoints,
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
  expect(currentQuest(c, content)).toBeNull();
});
test("on ne dépense pas plus de points qu'on n'en a, et le temple rend tout", () => {
  const c = { ...fresh(), level: 3 };
  expect([statPoints(c, content), skillPoints(c, content)]).toEqual([6, 2]);
  expect(spendStat(c, "constructor", content)).toBe(false);
  for (let i = 0; i < 4; i++) spendStat(c, "vitality", content);
  spendStat(c, "resistance", content);
  expect(characterStats(c, content)).toMatchObject({ maxHp: 72, resistances: { feu: 11, eau: 1 } });
  expect(c.hp).toBe(62);
  expect(learnSpell(c, "griffe-ronce", content)).toBe(false);
  expect(learnSpell(c, "tison", content)).toBe(false);
  expect(learnSpell(c, "ronces", content)).toBe(true);
  expect(improveSpell(c, "lien-seve", content)).toBe(false);
  expect(improveSpell(c, "tison", content)).toBe(true);
  expect(improveSpell(c, "tison", content)).toBe(false);
  expect(equipSpells(c, ["ronces", "tison"], content)).toBe(true);
  expect(equipSpells(c, ["lien-seve"], content)).toBe(false);
  resetPoints(c, content);
  expect([statPoints(c, content), skillPoints(c, content)]).toEqual([6, 2]);
  expect(c.known).toEqual(content.creatures.cendrel!.starters);
  expect(c.spells).toContain("tison");
  expect(c.spells).toHaveLength(4);
  expect(c.hp).toBe(60);
});
test("un sort amélioré fait vraiment plus de dégâts", () => {
  const damage = (rank: number) => {
    const s = duel({ hero: { ...hero(), ranks: { tison: rank } } });
    return previewCast(s, content, "p1", "tison", { x: 7, y: 4 })![0]!;
  };
  expect(damage(1)).toMatchObject({ damageMin: 13, damageMax: 16 });
  expect(damage(3)).toMatchObject({ damageMin: 17, damageMax: 21 });
});
test("un personnage d'avant les points est complété sans rien perdre", () => {
  const old = { id: "x", name: "lewis", creature: "cendrel", level: 2, xp: 30, hp: 41, berries: 3, spells: ["ronces", "tison", "lien-seve", "rempart"] } as unknown as Character;
  repairCharacter(old, content);
  expect(old).toMatchObject({ level: 2, xp: 30, hp: 41, spells: ["ronces", "tison", "lien-seve", "rempart"], known: ["ronces", "tison", "lien-seve", "rempart"], quests: {} });
  expect([statPoints(old, content), skillPoints(old, content)]).toEqual([3, 1]);
});
