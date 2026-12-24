import {
  act, activeUnits, castRefusal, computeDamage, createCharacter, createCombat, currentUnit, distance, healAtCenter, joinCombat, playMonsters, reachable, startCombat, terrain,
} from "@mmo/game-core";
import type { Action, CombatEvent, CombatState, Content, Pos, Unit } from "@mmo/game-core";

export type Bot = (s: CombatState, content: Content) => Action;
const END: Action = { type: "endTurn" };

function attacks(s: CombatState, content: Content, me: Unit, from: Pos = me.pos) {
  const foes = activeUnits(s).filter((u) => u.side !== me.side);
  return foes.flatMap((foe) => me.spells.flatMap((id) => {
    const spell = content.spells[id]!;
    const dmg = spell.effects.find((e) => e.type === "damage");
    if (!dmg || castRefusal(s, content, me, id, foe.pos, from)) return [];
    const value = Math.min(foe.hp, computeDamage(content, me, foe, spell.element, (dmg.min + dmg.max) / 2));
    return [{ action: { type: "cast", spell: id, target: { ...foe.pos } } as Action, value, perAp: value / spell.ap }];
  }));
}
const spots = (s: CombatState, me: Unit) =>
  [...reachable(terrain(s), me.pos, activeUnits(s).filter((u) => u !== me).map((u) => u.pos), me.mp).values()]
    .map((path) => ({ pos: path.at(-1) ?? me.pos, cost: path.length }));
const nearestFoe = (s: CombatState, me: Unit, p: Pos) =>
  Math.min(...activeUnits(s).filter((u) => u.side !== me.side).map((u) => distance(p, u.pos)));

/** Fonce et lance toujours le sort le plus fort. */
export const rusher: Bot = (s, content) => {
  const me = currentUnit(s)!;
  const best = attacks(s, content, me).sort((a, b) => b.value - a.value)[0];
  if (best) return best.action;
  if (me.ap < 2) return END;
  const near = nearestFoe(s, me, me.pos);
  const go = spots(s, me).sort((a, b) => nearestFoe(s, me, a.pos) - nearestFoe(s, me, b.pos))[0]!;
  return nearestFoe(s, me, go.pos) < near ? { type: "move", to: go.pos } : END;
};

/** Attaque de loin, puis s'éloigne avec les PM restants. */
export const tactician: Bot = (s, content) => {
  const me = currentUnit(s)!;
  const best = attacks(s, content, me).sort((a, b) => b.perAp - a.perAp)[0];
  if (best) return best.action;
  const cells = spots(s, me);
  const hit = cells.filter((c) => c.cost > 0 && attacks(s, content, me, c.pos).length > 0)
    .sort((a, b) => a.cost - b.cost || nearestFoe(s, me, b.pos) - nearestFoe(s, me, a.pos))[0];
  if (hit) return { type: "move", to: hit.pos };
  const guard = me.spells.find((id) => content.spells[id]!.effects.some((e) => e.type === "shield") && !castRefusal(s, content, me, id, me.pos));
  if (guard && nearestFoe(s, me, me.pos) <= 5) return { type: "cast", spell: guard, target: { ...me.pos } };
  // Sans cible à portée, laisse venir les monstres de mêlée, avance vers les tireurs.
  const foes = activeUnits(s).filter((u) => u.side !== me.side);
  const wait = s.round < 15 && (me.ap < content.rules.ap || foes.some((f) => content.monsters[f.monsterId!]!.ai === "melee"));
  const score = (p: Pos) => (wait ? nearestFoe(s, me, p) : -nearestFoe(s, me, p));
  const go = cells.sort((a, b) => score(b.pos) - score(a.pos) || a.cost - b.cost)[0]!;
  return score(go.pos) > score(me.pos) ? { type: "move", to: go.pos } : END;
};

export type Setup = { creature: string; spells: string[]; monsters: string[]; players?: number; level?: number; heroLevel?: number;
  /** Dépense les points comme un joueur : Puissance, et tous les sorts du niveau. */
  invest?: boolean; talent?: string; ranks?: Record<string, number>; arena?: string; seed: number; bot: Bot };

export function runCombat(content: Content, setup: Setup) {
  const s = createCombat(content, { arena: setup.arena ?? "clairiere", monsters: setup.monsters, seed: setup.seed, level: setup.level ?? 1 });
  const log: CombatEvent[] = [];
  const take = (r: ReturnType<typeof act>) => { if (!r.ok) throw new Error(`Action refusée : ${r.reason}`); log.push(...r.events); };
  for (let i = 1; i <= (setup.players ?? 1); i++) {
    const c = createCharacter(content, { id: `p${i}`, name: `Joueur ${i}`, creature: setup.creature, spells: setup.spells });
    c.level = setup.heroLevel ?? 1;
    if (setup.invest) c.stats.power = (c.level - 1) * content.rules.statPointsPerLevel;
    c.talent = setup.talent ?? null;
    c.ranks = { ...setup.ranks };
    healAtCenter(c, content);
    take(joinCombat(s, content, c));
  }
  const initial = structuredClone(s);
  take(startCombat(s, content));
  while (s.phase === "active" && s.round <= 60) {
    if (currentUnit(s)!.side === "monsters") log.push(...playMonsters(s, content));
    else take(act(s, content, currentUnit(s)!.id, setup.bot(s, content)));
  }
  return { state: s, log, initial };
}
