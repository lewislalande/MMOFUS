import type { Arena, CombatState, Pos } from "./types.ts";

export const samePos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const distance = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const posKey = (p: Pos) => `${p.x},${p.y}`;
export const DIRECTIONS: readonly Pos[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

export const tileAt = (arena: Arena, p: Pos) => arena.tiles[p.y]?.[p.x];
export const isWalkable = (arena: Arena, p: Pos) => tileAt(arena, p) === "floor";

/** Terrain du moment : celui de l'arène, plus les rochers posés par des sorts. */
export function terrain(s: CombatState): Arena {
  if (s.stones.length === 0) return s.arena;
  const tiles = s.arena.tiles.map((row) => [...row]);
  for (const p of s.stones) tiles[p.y]![p.x] = "rock";
  return { ...s.arena, tiles };
}

/** Plus courts chemins depuis `from`. Chaque valeur est le chemin, sans la case de départ. */
export function reachable(arena: Arena, from: Pos, blocked: Pos[], maxSteps = Infinity): Map<string, Pos[]> {
  const closed = new Set(blocked.map(posKey));
  const paths = new Map<string, Pos[]>([[posKey(from), []]]);
  const queue: Pos[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    const path = paths.get(posKey(current))!;
    if (path.length >= maxSteps) continue;
    for (const d of DIRECTIONS) {
      const next = { x: current.x + d.x, y: current.y + d.y };
      const key = posKey(next);
      if (paths.has(key) || closed.has(key) || !isWalkable(arena, next)) continue;
      paths.set(key, [...path, next]);
      queue.push(next);
    }
  }
  return paths;
}

/**
 * Vrai si le segment entre les centres de `a` et `b` ne traverse aucune case opaque.
 * Frôler un coin ne bloque pas. Le résultat est le même dans les deux sens.
 */
export function hasLineOfSight(arena: Arena, a: Pos, b: Pos, units: Pos[]): boolean {
  const opaque = new Set(units.map(posKey));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
      const cell = { x, y };
      if (samePos(cell, a) || samePos(cell, b)) continue;
      if (tileAt(arena, cell) !== "rock" && !opaque.has(posKey(cell))) continue;
      // La droite traverse la case si le centre est assez proche d'elle.
      const offset = Math.abs(dx * (y - a.y) - dy * (x - a.x));
      if (2 * offset < Math.abs(dx) + Math.abs(dy)) return false;
    }
  }
  return true;
}
