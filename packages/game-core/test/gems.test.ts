import { characterStats, createCharacter, gemPoints, giveGem, repairCharacter, setGem, takeGem, upgradeGem, winGem } from "@mmo/game-core";
import { expect, test } from "vitest";
import { content } from "./helpers.ts";

const fresh = () => createCharacter(content, { id: "a", name: "A", creature: "ondil" });

test("une gemme sertie renforce, retirée elle revient dans le sac", () => {
  const c = fresh(), before = characterStats(c, content);
  giveGem(c, "vitalite");
  // Pas de bracelet : rien à sertir.
  expect(setGem(c, "vitalite", content)).toBe(false);
  c.bracelet = [];
  expect(setGem(c, "puissance", content)).toBe(false);
  expect(setGem(c, "toString", content)).toBe(false);
  expect(setGem(c, "vitalite", content)).toBe(true);
  expect(c.gems).toEqual({});
  expect(gemPoints(c, "vitality", content)).toBe(1);
  const after = characterStats(c, content);
  expect(after.maxHp).toBe(before.maxHp + content.rules.statValue.vitality);
  expect(after.power).toBe(before.power);
  // Les points gagnés par une gemme ne se dépensent pas : ils partent avec elle.
  expect(c.stats.vitality).toBe(0);
  c.hp = after.maxHp;
  expect(takeGem(c, 3, content)).toBe(false);
  expect(takeGem(c, -1, content)).toBe(false);
  expect(takeGem(c, 0, content)).toBe(true);
  expect(c).toMatchObject({ hp: before.maxHp, gems: { vitalite: 1 }, bracelet: [] });
});
test("six emplacements, pas un de plus", () => {
  const c = fresh();
  c.bracelet = [];
  for (let i = 0; i < 8; i++) giveGem(c, "resistance");
  for (let i = 0; i < 6; i++) expect(setGem(c, "resistance", content)).toBe(true);
  expect(setGem(c, "resistance", content)).toBe(false);
  expect(c.gems).toEqual({ resistance: 2 });
  expect(characterStats(c, content).resistances.feu).toBe((characterStats(fresh(), content).resistances.feu ?? 0) + 6);
});
test("les gardiens ne laissent une gemme qu'à ceux qui ont le bracelet, et pas à tous les coups", () => {
  const c = fresh();
  expect(winGem(c, "voleur-lac", content, 0)).toBeNull();
  c.bracelet = [];
  expect(winGem(c, "clapotin-seul", content, 0)).toBeNull();
  expect(winGem(c, "voleur-lac", content, 0.3)).toBeNull();
  expect([0, 0.14, 0.16, 0.299].map((roll) => winGem(c, "voleur-lac", content, roll))).toEqual(["initiative", "initiative", "resistance", "resistance"]);
  expect(winGem(c, "gardien-foret", content, 0.29)).toBe("vitalite");
  expect(c.gems).toEqual({ initiative: 2, resistance: 2, vitalite: 1 });
});
test("un personnage d'avant les gemmes est complété, une gemme disparue du jeu est retirée", () => {
  const old = fresh() as Partial<ReturnType<typeof fresh>>;
  delete old.gems;
  delete old.bracelet;
  repairCharacter(old as ReturnType<typeof fresh>, content);
  expect(old).toMatchObject({ gems: {}, bracelet: null });
  const c = { ...fresh(), gems: { lune: 2, vitalite: 1, puissance: 0 }, bracelet: ["lune", ...Array(8).fill("vitalite")] };
  repairCharacter(c, content);
  expect(c.gems).toEqual({ vitalite: 1 });
  expect(c.bracelet).toEqual(Array(6).fill("vitalite"));
});
test("améliorer une gemme : le sac d'abord, puis le bracelet sans la déplacer, jamais sans les minerais", () => {
  const c = { ...fresh(), quests: { sertir: { step: 0, done: true } }, bracelet: ["puissance", "vitalite", "resistance"], gems: { vitalite: 1 } };
  const ores = () => ({ fer: 1, cuivre: 1, quartz: 1, cristal: 1 });
  c.ores = { fer: 9, cuivre: 9, quartz: 9 };
  expect(upgradeGem(c, "vitalite", content)).toBe(false);
  expect(c.ores).toEqual({ fer: 9, cuivre: 9, quartz: 9 });
  c.ores = { ...ores(), fer: 3 };
  expect(upgradeGem(c, "vitalite", content)).toBe(true);
  expect(c.gems).toEqual({ "vitalite-2": 1 });
  expect(c.ores).toEqual({ fer: 2 });
  const before = characterStats(c, content).maxHp;
  c.ores = ores();
  expect(upgradeGem(c, "vitalite", content)).toBe(true);
  expect(c.bracelet).toEqual(["puissance", "vitalite-2", "resistance"]);
  expect(characterStats(c, content).maxHp).toBe(before + 3);
  c.ores = ores();
  // Plus de gemme de ce genre, gemme au maximum, gemme inconnue : rien n'est dépensé.
  for (const id of ["vitalite", "vitalite-2", "initiative", "toString"]) expect(upgradeGem(c, id, content)).toBe(false);
  expect(c.ores).toEqual(ores());
  const old = { ...c, ores: { fer: 0, lune: 4, quartz: 2 } };
  repairCharacter(old, content);
  expect(old.ores).toEqual({ quartz: 2 });
});
