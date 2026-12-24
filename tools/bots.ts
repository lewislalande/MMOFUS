import {
  act, activeUnits, castRefusal, comboReady, computeDamage, createCharacter, createCombat, currentUnit, distance, healAtCenter, joinCombat, playMonsters, reachable, startCombat, terrain,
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
    const value = Math.min(foe.hp, computeDamage(content, me, foe, spell.element, ((dmg.min + dmg.max) / 2) * (1 + (comboReady(s, me, spell, foe) ? spell.combo!.damage ?? 0 : 0) / 100)));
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

/** Copie de travail : l'arène ne change jamais, inutile de la recopier. */
const fork = (s: CombatState, seed: number): CombatState => ({
  ...s, rng: seed, stones: [...s.stones], marks: [...s.marks],
  units: s.units.map((u) => ({ ...u, pos: { ...u.pos }, casts: { ...u.casts } })),
});
/** Ce que valent les sorts lancés : dégâts, soins, bouclier, K.-O., états utiles au tour suivant, PM gardés pour reculer. */
function worth(s: CombatState, content: Content, id: string): number {
  if (s.phase === "ended") return s.winner === "players" ? 10_000 : -10_000;
  const me = s.units.find((u) => u.id === id)!;
  const uses = new Set(me.spells.map((x) => content.spells[x]!.combo?.on));
  let value = me.hp + 0.6 * me.shield + 0.5 * me.mp;
  for (const u of s.units) {
    if (u.side === me.side) { if (u !== me) value += 0.8 * u.hp; continue; }
    if (u.hp <= 0) continue;
    value -= u.hp + 10;
    value += Math.min(u.hp, u.burnTurns * content.rules.burnDamage) + 2 * u.slowed;
    // Un état posé ne vaut quelque chose que s'il reste assez de PV pour en profiter.
    if ((uses.has("burning") && u.burnTurns > 1) || (uses.has("soaked") && u.soakTurns > 1) || (uses.has("slowed") && u.slowTurns > 1)) value += Math.min(6, u.hp / 4);
    if (u.shell > 0 && u.cracked > 0) value += 15;
  }
  return value;
}
const targetsOf = (s: CombatState, content: Content, me: Unit, id: string): Pos[] => {
  const spell = content.spells[id]!;
  const foes = activeUnits(s).filter((u) => u.side !== me.side).map((u) => u.pos);
  const around = (p: Pos) => [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];
  const cells = spell.effects.some((e) => e.type === "stone") ? foes.flatMap(around)
    : spell.maxRange === 0 || spell.effects.every((e) => e.type === "heal" || e.type === "haste" || e.type === "shield") ? [me.pos] : foes;
  return cells.filter((p) => !castRefusal(s, content, me, id, p));
};
/**
 * Un bon joueur : il essaie des tours complets (déplacements, sorts, recul), garde les plus prometteurs,
 * puis choisit celui qui le laisse dans la meilleure situation une fois les monstres passés.
 */
export const planner: Bot = (s, content) => {
  const id = currentUnit(s)!.id;
  const ends: { score: number; actions: Action[]; state: CombatState }[] = [];
  let tries = 0;
  const explore = (state: CombatState, actions: Action[], moves: number, depth: number) => {
    const me = state.units.find((u) => u.id === id)!;
    ends.push({ score: worth(state, content, id), actions, state });
    if (state.phase !== "active" || depth === 0 || me.hp <= 0 || currentUnit(state)?.id !== id) return;
    const next = (action: Action, moved: number) => {
      if (tries++ > 400) return;
      const copy = fork(state, 1 + tries * 7919);
      if (act(copy, content, id, action).ok) explore(copy, [...actions, action], moves - moved, depth - 1);
    };
    for (const spell of me.spells) for (const target of targetsOf(state, content, me, spell)) next({ type: "cast", spell, target: { ...target } }, 0);
    if (moves === 0 || me.mp === 0) return;
    // Quelques cases d'où un sort part, d'abord celles d'où un enchaînement est prêt.
    const foes = activeUnits(state).filter((u) => u.side !== me.side);
    const useful = spots(state, me).filter((c) => c.cost > 0).map((c) => {
      const open = me.spells.filter((x) => content.spells[x]!.maxRange > 0 && foes.some((u) => !castRefusal(state, content, me, x, u.pos, c.pos)));
      const combo = open.some((x) => foes.some((u) => comboReady(state, { ...me, pos: c.pos }, content.spells[x]!, u) && !castRefusal(state, content, me, x, u.pos, c.pos)));
      return { ...c, rank: open.length * 2 + (combo ? 5 : 0) - 0.3 * c.cost };
    }).filter((c) => c.rank > 0).sort((a, b) => b.rank - a.rank).slice(0, 5);
    for (const c of useful) next({ type: "move", to: c.pos }, 1);
  };
  explore(s, [], 2, 5);
  let best = { score: -Infinity, first: END as Action };
  for (const end of ends.sort((a, b) => b.score - a.score).slice(0, 7)) {
    const me = end.state.units.find((u) => u.id === id)!;
    const stay = { pos: me.pos, cost: 0 };
    // Où finir : sur place, ou au plus loin des monstres, ou plus près s'il n'a rien pu faire.
    const cells = end.state.phase === "active" && me.mp > 0 ? spots(end.state, me) : [];
    const back = [...cells].sort((a, b) => nearestFoe(end.state, me, b.pos) - nearestFoe(end.state, me, a.pos) || a.cost - b.cost)[0];
    const closer = [...cells].sort((a, b) => nearestFoe(end.state, me, a.pos) - nearestFoe(end.state, me, b.pos) || a.cost - b.cost)[0];
    for (const c of new Set([stay, back, end.actions.length ? undefined : closer])) {
      if (!c) continue;
      const copy = fork(end.state, 77);
      if (copy.phase === "active") {
        if (c.cost > 0) act(copy, content, id, { type: "move", to: c.pos });
        if (copy.phase === "active") act(copy, content, id, END);
        playMonsters(copy, content);
      }
      const mine = copy.units.find((u) => u.id === id)!;
      const score = worth(copy, content, id) + 0.3 * mine.hp - 0.4 * Math.max(0, copy.phase === "active" ? nearestFoe(copy, mine, mine.pos) - 4 : 0);
      if (score > best.score) best = { score, first: end.actions[0] ?? (c.cost > 0 ? { type: "move", to: c.pos } : END) };
    }
  }
  return best.first;
};
/** Lance ses sorts au hasard, sans gâcher ses PA ni réfléchir aux enchaînements. */
export const scatter: Bot = (s, content) => {
  const me = currentUnit(s)!;
  const now = attacks(s, content, me);
  if (now.length) return now[(s.rng >>> 3) % now.length]!.action;
  return tactician(s, content);
};
