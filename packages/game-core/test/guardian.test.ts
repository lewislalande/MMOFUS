import { act, computeDamage, createCharacter, createCombat, Fight, findUnit, joinCombat, startCombat } from "@mmo/game-core";
import type { CombatEvent } from "@mmo/game-core";
import { expect, test } from "vitest";
import { cast, content, end, hero, ok, openArena, unit } from "./helpers.ts";

/** Un joueur et le Veilleur seul, sur terrain vide. */
function face(heroPos = { x: 7, y: 9 }, wall?: { x: number; y: number }) {
  const s = createCombat(content, { arena: "coeur", monsters: ["veilleur"], seed: 3 });
  ok(joinCombat(s, content, hero("p1", "ondil", ["jet-vif", "ressac"])));
  s.arena = openArena();
  if (wall) s.arena.tiles[wall.y]![wall.x] = "rock";
  Object.assign(findUnit(s, "p1")!, { initiative: 99, pos: heroPos });
  findUnit(s, "m1")!.pos = { x: 7, y: 7 };
  ok(startCombat(s, content));
  return s;
}

test("la coquille arrête la moitié des dégâts ; un choc la brise jusqu'à la fin du tour suivant du Veilleur", () => {
  const s = face({ x: 7, y: 9 }, { x: 7, y: 6 }), me = unit(s, "p1"), boss = unit(s, "m1");
  const damage = () => computeDamage(content, me, boss, "plante", 200);
  const closed = damage();
  const events = ok(cast(s, "ressac", { x: 7, y: 7 }));
  expect(events.some((e) => e.type === "status" && e.status === "cracked")).toBe(true);
  expect(damage()).toBe(closed * 2);
  end(s);
  // Pendant le tour du Veilleur elle est encore brisée, puis elle se referme.
  expect(damage()).toBe(closed * 2);
  end(s);
  expect(damage()).toBe(closed);
});
test("une poussée sans choc ne brise rien", () => {
  const s = face();
  ok(cast(s, "ressac", { x: 7, y: 7 }));
  expect(unit(s, "m1").cracked).toBe(0);
});
test("l'Onde s'annonce : elle frappe au tour suivant les cases marquées, pas la cible", () => {
  const s = face();
  end(s);
  const marked = ok(cast(s, "onde", { x: 7, y: 7 })).find((e) => e.type === "marked");
  expect(marked).toMatchObject({ unit: "m1", spell: "onde" });
  expect(s.marks[0]!.cells).toHaveLength(13);
  expect(unit(s, "p1").hp).toBe(60);
  expect(unit(s, "m1").ap).toBe(0);
  end(s);
  // Resté dans la zone : touché. Sorti à temps : rien.
  const stay = structuredClone(s);
  const struck = end(stay);
  expect(struck.filter((e: CombatEvent) => e.type === "struck")).toHaveLength(1);
  expect(unit(stay, "p1").hp).toBeLessThan(60);
  expect(stay.marks).toEqual([]);
  ok(act(s, content, "p1", { type: "move", to: { x: 7, y: 10 } }));
  end(s);
  expect(unit(s, "p1").hp).toBe(60);
});
test("l'annonce disparaît avec le Veilleur", () => {
  const s = face();
  end(s);
  ok(cast(s, "onde", { x: 7, y: 7 }));
  end(s);
  unit(s, "m1").hp = 1;
  ok(cast(s, "jet-vif", { x: 7, y: 7 }));
  expect(s).toMatchObject({ phase: "ended", winner: "players", marks: [] });
});
test("donjon : 4 monstres jusqu'à 4 joueurs, puis un de plus par joueur ; plus de PV à plusieurs", () => {
  const start = (players: number) => new Fight(content, "couveuse-coeur", 1, 0, undefined, players).state.units;
  expect([1, 4, 5, 6, 8].map((n) => start(n).length)).toEqual([4, 4, 5, 6, 8]);
  const boss = (n: number) => start(n).find((u) => u.monsterId === "veilleur")!.maxHp;
  expect(boss(2)).toBeGreaterThan(boss(1));
  // Dans le monde ouvert, la difficulté reste fixe.
  const open = (n: number) => new Fight(content, "gardien-foret", 1, 0, undefined, n).state.units.map((u) => u.maxHp);
  expect(open(6)).toEqual(open(1));
  expect(start(1).every((u) => u.ap === (u.monsterId === "veilleur" ? 4 : 3))).toBe(true);
});
test("un monstre ordinaire n'a ni coquille ni réplique", () => {
  const c = createCharacter(content, { id: "p1", name: "A", creature: "ammon" });
  const s = createCombat(content, { arena: "clairiere", monsters: ["epineux"], seed: 1 });
  ok(joinCombat(s, content, c));
  expect(unit(s, "m1")).toMatchObject({ shell: 0, cracked: 0, maxAp: 6 });
});
