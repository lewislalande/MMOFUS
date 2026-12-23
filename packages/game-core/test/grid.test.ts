import { hasLineOfSight, reachable, posKey } from "@mmo/game-core";
import { expect, test } from "vitest";
import { content, openArena } from "./helpers.ts";

test("un rocher bloque la vue, un trou non, un combattant oui", () => {
  const a = openArena();
  const [from, to] = [{ x: 1, y: 1 }, { x: 5, y: 1 }];
  expect(hasLineOfSight(a, from, to, [])).toBe(true);
  expect(hasLineOfSight(a, from, to, [{ x: 3, y: 1 }])).toBe(false);
  a.tiles[1]![3] = "hole";
  expect(hasLineOfSight(a, from, to, [])).toBe(true);
  a.tiles[1]![3] = "rock";
  expect(hasLineOfSight(a, from, to, [])).toBe(false);
});

test("frôler un coin ne bloque pas la vue", () => {
  const a = openArena();
  a.tiles[1]![2] = "rock";
  expect(hasLineOfSight(a, { x: 1, y: 1 }, { x: 2, y: 2 }, [])).toBe(true);
  expect(hasLineOfSight(a, { x: 1, y: 1 }, { x: 3, y: 2 }, [])).toBe(false);
});

test("la ligne de vue est identique dans les deux sens, sur toute l'arène", () => {
  const a = content.arenas.clairiere!;
  const cells = a.tiles.flatMap((row, y) => row.map((_, x) => ({ x, y })));
  for (const p of cells) for (const q of cells) {
    if (hasLineOfSight(a, p, q, []) !== hasLineOfSight(a, q, p, [])) throw new Error(`${posKey(p)} / ${posKey(q)}`);
  }
});

test("le déplacement contourne les obstacles et ne va pas en diagonale", () => {
  const a = openArena(3);
  expect(reachable(a, { x: 0, y: 0 }, []).get("1,1")).toHaveLength(2);
  a.tiles[0]![1] = "hole";
  expect(reachable(a, { x: 0, y: 0 }, []).get("2,0")).toHaveLength(4);
  expect(reachable(a, { x: 0, y: 0 }, [{ x: 0, y: 1 }]).size).toBe(1);
});
