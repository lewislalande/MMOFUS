import { act, activeUnits, castRefusal, currentUnit } from "./combat.ts";
import { DIRECTIONS, distance, posKey, reachable } from "./grid.ts";
import type { Action, CombatEvent, CombatState, Content, Pos, Unit } from "./types.ts";

const END: Action = { type: "endTurn" };

/** Prochaine action du monstre dont c'est le tour. Elle passe ensuite par `act`, comme celle d'un joueur. */
export function chooseMonsterAction(s: CombatState, content: Content): Action {
  const me = currentUnit(s);
  const monster = me?.monsterId ? content.monsters[me.monsterId] : undefined;
  if (!me || !monster) return END;
  const others = activeUnits(s).filter((u) => u !== me);
  const targets = byPriority(s, me, others);
  if (targets.length === 0) return END;
  const steps = reachable(s.arena, me.pos, others.map((u) => u.pos), me.mp);
  const cells = [...steps.entries()].map(([key, path]) => ({ pos: path.at(-1) ?? me.pos, cost: path.length, key }));
  const nearest = (p: Pos) => Math.min(...targets.map((t) => distance(p, t.pos)));

  // Attaquer, en se déplaçant si nécessaire.
  for (const target of targets) {
    for (const spell of me.spells) {
      const from = cells.filter((c) => castRefusal(s, content, me, spell, target.pos, c.pos) === null);
      if (from.length === 0) continue;
      const here = from.find((c) => c.cost === 0);
      const best = monster.ai === "ranged"
        ? from.sort((a, b) => nearest(b.pos) - nearest(a.pos) || a.cost - b.cost)[0]!
        : here ?? from.sort((a, b) => a.cost - b.cost)[0]!;
      if (best.cost === 0 || (here && nearest(best.pos) <= nearest(me.pos))) {
        return { type: "cast", spell, target: { ...target.pos } };
      }
      return { type: "move", to: best.pos };
    }
  }

  const canStillAttack = me.spells.some((id) => me.ap >= content.spells[id]!.ap);
  if (!canStillAttack) {
    if (monster.ai !== "ranged") return END;
    const away = cells.sort((a, b) => nearest(b.pos) - nearest(a.pos) || a.cost - b.cost)[0]!;
    return nearest(away.pos) > nearest(me.pos) ? { type: "move", to: away.pos } : END;
  }

  const closer = stepToward(s, me, targets[0]!, others, steps);
  return closer ? { type: "move", to: closer } : END;
}

/** Cibles accessibles d'abord, la plus proche, puis la plus affaiblie. */
function byPriority(s: CombatState, me: Unit, others: Unit[]): Unit[] {
  const paths = reachable(s.arena, me.pos, others.map((u) => u.pos));
  const walk = (t: Unit) => {
    const lengths = DIRECTIONS.map((d) => paths.get(posKey({ x: t.pos.x + d.x, y: t.pos.y + d.y }))?.length ?? Infinity);
    return Math.min(...lengths);
  };
  return others
    .filter((u) => u.side !== me.side)
    .map((unit) => ({ unit, walk: walk(unit), far: distance(me.pos, unit.pos) }))
    .sort((a, b) => (a.walk === b.walk ? 0 : a.walk - b.walk) || a.far - b.far || a.unit.hp - b.unit.hp)
    .map((t) => t.unit);
}

/** Avance vers la cible. Si des alliés barrent la route, suit quand même le chemin le plus loin possible. */
function stepToward(s: CombatState, me: Unit, target: Unit, others: Unit[], steps: Map<string, Pos[]>): Pos | null {
  if (me.mp === 0) return null;
  for (const blocked of [others.filter((u) => u !== target), []]) {
    const path = reachable(s.arena, me.pos, blocked.map((u) => u.pos)).get(posKey(target.pos));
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
