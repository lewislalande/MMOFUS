import { isFree, isSolidTerrain, reachable, posKey } from "@mmo/game-core";
import type { Content, Terrain, World } from "@mmo/game-core";
import { z } from "zod";
import raw from "../data/world.json" with { type: "json" };

const LEGEND: Record<string, Terrain> = {
  ".": "grass", ":": "path", ",": "blight", ";": "road", T: "tree", x: "deadTree", r: "ruin", o: "rubble", "~": "acid",
};
const int = z.int().min(0);
const schema = z.strictObject({
  name: z.string().min(1),
  spawn: z.strictObject({ x: z.number(), y: z.number() }),
  safe: z.strictObject({ x: int, y: int, w: int, h: int }),
  buildings: z.array(z.strictObject({
    id: z.string(), kind: z.enum(["temple", "care", "shop", "abandoned", "house"]), name: z.string(), x: int, y: int, w: int, h: int,
  })),
  npcs: z.array(z.strictObject({ id: z.string(), name: z.string().min(1), sprite: z.string(), x: z.number(), y: z.number(), sells: z.array(z.string()).optional(), idle: z.array(z.string()).min(1) })),
  groups: z.array(z.strictObject({ id: z.string(), encounter: z.string(), x: z.number(), y: z.number(), radius: z.number().min(0) })),
  rows: z.array(z.string().regex(/^[.:,;Txro~]+$/)).min(1),
});

/** Vérifie la carte : dimensions, rencontres connues, et tout ce qui compte est accessible à pied. */
export function loadWorld(content: Content, input: unknown = raw): World {
  const data = schema.parse(input);
  const fail = (why: string): never => { throw new Error(`Carte « ${data.name} » : ${why}`); };
  const width = data.rows[0]!.length;
  if (data.rows.some((r) => r.length !== width)) fail("lignes de longueurs différentes");
  const terrain = data.rows.map((row) => [...row].map((c) => LEGEND[c]!));
  const solid = terrain.map((row) => row.map(isSolidTerrain));
  for (const b of data.buildings) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      if (solid[y]?.[x] === undefined) fail(`« ${b.id} » sort de la carte`);
      solid[y]![x] = true;
    }
  }
  const { rows: _, ...rest } = data;
  const world: World = { ...rest, width, height: data.rows.length, terrain, solid };
  if (!isFree(world, world.spawn)) fail("le point d'arrivée est bloqué");
  const tiles = solid.map((row) => row.map((s) => (s ? "rock" as const : "floor" as const)));
  const paths = reachable({ id: "monde", width, height: world.height, theme: "blight", tiles, playerStarts: [], monsterStarts: [] },
    { x: Math.floor(world.spawn.x), y: Math.floor(world.spawn.y) }, []);
  const near = (x: number, y: number) => paths.has(posKey({ x: Math.floor(x), y: Math.floor(y) }));
  for (const g of world.groups) {
    if (!Object.hasOwn(content.encounters, g.encounter)) fail(`rencontre inconnue « ${g.encounter} »`);
    if (!isFree(world, g) || !near(g.x, g.y)) fail(`le groupe « ${g.id} » est inaccessible`);
  }
  for (const b of world.buildings) if (!near(b.x + b.w / 2, b.y + b.h)) fail(`l'entrée de « ${b.id} » est bloquée`);
  for (const n of world.npcs) if (!isFree(world, n) || !near(n.x, n.y)) fail(`« ${n.name} » est inaccessible`);
  for (const n of world.npcs) for (const i of n.sells ?? []) if (!Object.hasOwn(content.items, i)) fail(`« ${n.name} » vend un objet inconnu « ${i} »`);
  for (const q of content.quests) {
    if (!world.npcs.some((n) => n.id === q.giver)) fail(`la quête « ${q.name} » n'a personne pour la donner`);
    const { goal } = q;
    if (goal.type === "rooms" && !world.buildings.some((b) => b.id === goal.building)) fail(`la quête « ${q.name} » cherche un bâtiment absent`);
  }
  return world;
}
