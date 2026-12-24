import { applyOutcome, buyItem, repairCharacter, useItem, characterStats, combatOutcomes, createCombat, eatBerry, gainXp, healAtCenter, joinCombat, leaveCombat, startCombat } from "@mmo/game-core";
import { expect, test } from "vitest";
import { cast, content, duel, hero, ok, unit } from "./helpers.ts";

test("les PV restants sont conservés après une victoire", () => {
  const s = duel();
  unit(s, "p1").hp = 17; unit(s, "m1").hp = 1;
  ok(cast(s, "tison", { x: 7, y: 4 }));
  const c = hero();
  const [outcome] = combatOutcomes(s, content);
  expect(outcome).toMatchObject({ won: true, hp: 17, xp: 25 });
  applyOutcome(c, outcome!, content);
  expect(c).toMatchObject({ hp: 17, xp: 25 });
  expect(combatOutcomes(s, content)).toEqual([outcome]);
});

test("à deux, 100 XP rapportent 60 chacun ; un K.-O. finit à 1 PV ; un joueur parti ne reçoit rien", () => {
  const s = createCombat(content, { arena: "clairiere", monsters: ["epineux", "epineux", "epineux", "epineux"], seed: 3 });
  for (const id of ["p1", "p2", "p3"]) ok(joinCombat(s, content, hero(id)));
  ok(startCombat(s, content));
  ok(leaveCombat(s, content, "p3"));
  unit(s, "p2").hp = 0;
  s.phase = "ended"; s.winner = "players";
  const [a, b, c] = combatOutcomes(s, content);
  expect(a).toMatchObject({ won: true, xp: 60, hp: 50 });
  expect(b).toMatchObject({ won: true, xp: 60, hp: 1 });
  expect(c).toMatchObject({ won: false, xp: 0, berry: false });
});

test("une défaite rend tous les PV et ne retire rien", () => {
  const s = duel();
  ok(leaveCombat(s, content, "p1"));
  const c = { ...hero(), level: 3, xp: 40, hp: 5, berries: 2 };
  const [o] = combatOutcomes(s, content);
  applyOutcome(c, o!, content);
  expect(c).toMatchObject({ level: 3, xp: 40, berries: 2 });
  healAtCenter(c, content);
  expect(c.hp).toBe(60);
});

test("les baies soignent 20 PV, sans dépasser le maximum ni se gaspiller", () => {
  const c = { ...hero(), hp: 10 };
  expect(eatBerry(c, content)).toBe(true);
  expect(c).toMatchObject({ hp: 30, berries: 2 });
  eatBerry(c, content);
  expect(c.hp).toBe(50);
  expect(eatBerry(c, content)).toBe(false);
  expect(c.berries).toBe(1);
});

test("montée de niveau, y compris plusieurs à la fois, plafonnée au niveau maximum", () => {
  const c = hero();
  c.hp = 10;
  gainXp(c, 350, content);
  expect(c).toMatchObject({ level: 3, xp: 50, hp: 20 });
  expect(characterStats(c, content)).toMatchObject({ maxHp: 60, power: 10 });
  gainXp(c, 99999, content);
  expect(c).toMatchObject({ level: content.rules.maxLevel, xp: 0 });
});

test("potions : achetées avec des pièces, bues hors combat, jamais gaspillées", () => {
  const c = hero();
  const { potion } = content.items;
  c.coins = potion!.price * 2 - 1;
  expect(buyItem(c, "potion", content)).toBe(true);
  expect(buyItem(c, "potion", content)).toBe(false);
  expect(buyItem(c, "toString", content)).toBe(false);
  expect(c).toMatchObject({ coins: potion!.price - 1, items: { potion: 1 } });
  expect(useItem(c, "potion", content)).toBe(false);
  c.hp = 1;
  expect(useItem(c, "potion", content)).toBe(true);
  expect(c.hp).toBe(1 + potion!.heal);
  expect(c.items).toEqual({});
  c.hp = 1;
  expect(useItem(c, "potion", content)).toBe(false);
  c.coins = 10_000;
  c.items.potion = potion!.max;
  expect(buyItem(c, "potion", content)).toBe(false);
});
test("un personnage d'avant les pièces reçoit un sac vide", () => {
  const { coins: _, items: __, ...old } = hero();
  const c = old as ReturnType<typeof hero>;
  repairCharacter(c, content);
  expect(c).toMatchObject({ coins: 0, items: {} });
});
