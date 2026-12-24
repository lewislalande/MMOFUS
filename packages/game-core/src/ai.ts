import { act, activeUnits, affectedCells, castRefusal, computeDamage, concerns, currentUnit } from "./combat.ts";
import { DIRECTIONS, distance, hasLineOfSight, posKey, reachable, samePos, terrain } from "./grid.ts";
import type { Action, CombatEvent, CombatState, Content, Pos, Unit } from "./types.ts";

const END: Action = { type: "endTurn" };

type Option = { action: Action; score: number };

/** Prochaine action du monstre dont c'est le tour. Elle passe ensuite par `act`, comme celle d'un joueur. */
export function chooseMonsterAction(s: CombatState, content: Content): Action {
  const me = currentUnit(s);
  const monster = me?.monsterId ? content.monsters[me.monsterId] : undefined;
  if (!me || !monster) return END;
  const others = activeUnits(s).filter((u) => u !== me);
  const targets = byPriority(s, me, others, monster.ai === "hunter");
  if (targets.length === 0) return END;
  const ranged = monster.ai === "ranged";
  const steps = reachable(terrain(s), me.pos, others.map((u) => u.pos), me.mp);
  const cells = [...steps.values()].map((path) => ({ pos: path.at(-1) ?? me.pos, cost: path.length }));
  const nearest = (p: Pos) => Math.min(...targets.map((t) => distance(p, t.pos)));

  // Se protéger avant d'aller au contact.
  const guard = me.spells.find((id) => content.spells[id]!.effects.some((e) => e.type === "shield") && castRefusal(s, content, me, id, me.pos) === null);
  if (guard && nearest(me.pos) <= me.mp + 1) return { type: "cast", spell: guard, target: { ...me.pos } };

  // Une grande frappe annoncée passe avant le reste, si quelqu'un est dans la zone.
  const windup = me.spells.find((id) => { const spell = content.spells[id]!; return spell.windup && castRefusal(s, content, me, id, me.pos) === null && nearest(me.pos) <= spell.radius; });
  if (windup) return { type: "cast", spell: windup, target: { ...me.pos } };

  // Soigner l'allié le plus mal en point, puis attaquer la cible prioritaire.
  const wounded = [me, ...others.filter((u) => u.side === me.side)]
    .filter((u) => u.maxHp - u.hp >= 6)
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  for (const goal of [...wounded, ...targets]) {
    let best: Option | null = null;
    for (const id of me.spells) {
      const spell = content.spells[id]!;
      if (spell.windup || me.ap < spell.ap || spell.effects.some((e) => e.type === "heal") !== (goal.side === me.side)) continue;
      for (const cell of cells) {
        for (const target of affectedCells(spell, goal.pos)) {
          if (castRefusal(s, content, me, id, target, cell.pos) !== null) continue;
          const area = affectedCells(spell, target);
          const hit = (p: Pos) => area.some((c) => samePos(c, p));
          // Jamais au prix de blesser un allié, ou soi-même.
          const hurts = (u: Unit) => spell.effects.some((e) => e.type === "damage" && concerns(e, me, u));
          if (goal.side !== me.side && ((hit(cell.pos) && hurts(me)) || others.some((u) => u.side === me.side && hit(u.pos) && hurts(u)))) continue;
          const value = targets.filter((t) => hit(t.pos)).reduce((sum, t) => sum + worth(content, me, t, id, cell.pos), 0);
          const place = ranged ? 0.6 * Math.min(nearest(cell.pos), 6) - 0.1 * cell.cost : -0.2 * cell.cost;
          const score = (10 * value) / spell.ap + place;
          if (best && best.score >= score) continue;
          best = { score, action: cell.cost === 0 ? { type: "cast", spell: id, target: { ...target } } : { type: "move", to: cell.pos } };
        }
      }
    }
    if (best) return best.action;
  }

  const canStillAttack = me.spells.some((id) => {
    const spell = content.spells[id]!;
    return me.ap >= spell.ap && spell.effects.some((e) => e.type === "damage");
  });
  if (!canStillAttack) return ranged ? takeCover(s, me, others, targets, cells, nearest) : END;
  const closer = stepToward(s, me, targets[0]!, others, steps);
  return closer ? { type: "move", to: closer } : END;
}

/** Intérêt d'un sort sur une cible : dégâts attendus, K.-O. et ralentissement utile. */
function worth(content: Content, me: Unit, target: Unit, spellId: string, from: Pos): number {
  const spell = content.spells[spellId]!;
  let value = 0;
  for (const e of spell.effects) {
    if (e.type === "damage") {
      const damage = computeDamage(content, me, target, spell.element, (e.min + e.max) / 2);
      value += damage >= target.hp ? damage + 15 : damage;
    }
    if (e.type === "slow" && !target.slowed && distance(from, target.pos) > 1) value += 4;
  }
  return value;
}

/** Après avoir tiré, se cache des joueurs si possible, sinon s'éloigne. */
function takeCover(
  s: CombatState, me: Unit, others: Unit[], targets: Unit[], cells: { pos: Pos; cost: number }[], nearest: (p: Pos) => number,
): Action {
  if (me.mp === 0) return END;
  const allies = others.filter((u) => u.side === me.side).map((u) => u.pos);
  const safety = (p: Pos) => {
    const seen = targets.filter((t) => hasLineOfSight(terrain(s), t.pos, p, allies)).length;
    return -10 * seen + Math.min(nearest(p), 7);
  };
  const best = cells.map((c) => ({ ...c, safety: safety(c.pos) })).sort((a, b) => b.safety - a.safety || a.cost - b.cost)[0]!;
  return best.cost > 0 && best.safety > safety(me.pos) ? { type: "move", to: best.pos } : END;
}

/** Cibles accessibles d'abord, la plus proche, puis la plus affaiblie. Un chasseur regarde d'abord les blessures. */
function byPriority(s: CombatState, me: Unit, others: Unit[], hunter = false): Unit[] {
  const paths = reachable(terrain(s), me.pos, others.map((u) => u.pos));
  const walk = (t: Unit) => {
    const lengths = DIRECTIONS.map((d) => paths.get(posKey({ x: t.pos.x + d.x, y: t.pos.y + d.y }))?.length ?? Infinity);
    return Math.min(...lengths);
  };
  return others
    .filter((u) => u.side !== me.side)
    .map((unit) => ({ unit, walk: walk(unit), far: distance(me.pos, unit.pos) }))
    .sort((a, b) => (hunter ? Number(a.walk === Infinity) - Number(b.walk === Infinity) || a.unit.hp / a.unit.maxHp - b.unit.hp / b.unit.maxHp : 0) || (a.walk === b.walk ? 0 : a.walk - b.walk) || a.far - b.far || a.unit.hp - b.unit.hp)
    .map((t) => t.unit);
}

/** Avance vers la cible. Si des alliés barrent la route, suit quand même le chemin le plus loin possible. */
function stepToward(s: CombatState, me: Unit, target: Unit, others: Unit[], steps: Map<string, Pos[]>): Pos | null {
  if (me.mp === 0) return null;
  for (const blocked of [others.filter((u) => u !== target), []]) {
    const path = reachable(terrain(s), me.pos, blocked.map((u) => u.pos)).get(posKey(target.pos));
    if (!path) continue;
    const reachableSteps = path.slice(0, me.mp).filter((p) => steps.has(posKey(p)));
    const last = reachableSteps.at(-1);
    if (last) return last;
  }
  return null;
}

/** Joue tous les tours de monstres à la suite, jusqu'au tour d'un joueur ou à la fin du combat. */
export function playMonsters(s: CombatState, content: Content): CombatEvent[] {
  const events: CombatEvent[] = [];
  while (s.phase === "active" && currentUnit(s)?.side === "monsters") {
    const me = currentUnit(s)!;
    const result = act(s, content, me.id, chooseMonsterAction(s, content));
    if (!result.ok) throw new Error(`L'IA a proposé une action refusée : ${result.reason}`);
    events.push(...result.events);
  }
  return events;
}
