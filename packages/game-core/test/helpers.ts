import { loadContent } from "@mmo/content";
import { act, createCharacter, createCombat, currentUnit, findUnit, joinCombat, startCombat } from "@mmo/game-core";
import type { Arena, Character, CombatEvent, CombatState, Pos, Result } from "@mmo/game-core";

export const content = loadContent();
const monsterSpells = new Set(Object.values(content.monsters).flatMap((m) => m.spells));
export const ALL = Object.keys(content.spells).filter((s) => !monsterSpells.has(s));

export const hero = (id = "p1", creature = "cendrel", spells = ["tison", "brasier", "ressac", "rempart"]): Character =>
  createCharacter(content, { id, name: id, creature, spells });

export const openArena = (size = 15): Arena => ({
  id: "test", theme: "blight", width: size, height: size, playerStarts: [], monsterStarts: [],
  tiles: Array.from({ length: size }, () => Array.from({ length: size }, () => "floor" as const)),
});

/** Combat démarré sur terrain vide, positions imposées, p1 joue en premier. */
export function duel(opts: { hero?: Character; heroPos?: Pos; monsters?: { id: string; pos: Pos }[]; seed?: number } = {}): CombatState {
  const monsters = opts.monsters ?? [{ id: "epineux", pos: { x: 7, y: 4 } }];
  const s = createCombat(content, { arena: "clairiere", monsters: monsters.map((m) => m.id), seed: opts.seed ?? 1 });
  ok(joinCombat(s, content, opts.hero ?? hero()));
  s.arena = openArena();
  findUnit(s, "p1")!.pos = opts.heroPos ?? { x: 7, y: 7 };
  findUnit(s, "p1")!.initiative = 99;
  monsters.forEach((m, i) => { findUnit(s, `m${i + 1}`)!.pos = { ...m.pos }; });
  ok(startCombat(s, content));
  return s;
}

export function ok(r: Result): CombatEvent[] {
  if (!r.ok) throw new Error(`Refusé : ${r.reason}`);
  return r.events;
}
export const cast = (s: CombatState, spell: string, target: Pos, unit = currentUnit(s)!.id) =>
  act(s, content, unit, { type: "cast", spell, target });
export const end = (s: CombatState) => ok(act(s, content, currentUnit(s)!.id, { type: "endTurn" }));
export const unit = (s: CombatState, id: string) => findUnit(s, id)!;
