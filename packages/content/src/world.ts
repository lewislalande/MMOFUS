import { isFree, isSolidTerrain, reachable, posKey } from "@mmo/game-core";
import type { Content, Terrain, World } from "@mmo/game-core";
import { z } from "zod";
import raw from "../data/world.json" with { type: "json" };

const LEGEND: Record<string, Terrain> = {
  ".": "grass", ":": "path", ",": "blight", ";": "road", T: "tree", x: "deadTree", r: "ruin", o: "rubble", "~": "acid", f: "forest", P: "pine", s: "stump", "#": "rock", c: "cave",
  l: "shore", a: "sand", w: "water", W: "willow", e: "reed", V: "fog", m: "scree", n: "snow", M: "cliff", S: "snowPine", F: "fir", h: "ash", L: "lava", B: "basalt", K: "charred",
};
const int = z.int().min(0);
const schema = z.strictObject({
  name: z.string().min(1),
  spawn: z.strictObject({ x: z.number(), y: z.number() }),
  zones: z.array(z.strictObject({ id: z.string(), name: z.string().min(1), x: int, y: int, w: int, h: int, safe: z.boolean() })).min(1),
  tracks: z.array(z.strictObject({ x: z.number(), y: z.number() })).default([]),
  buildings: z.array(z.strictObject({
    id: z.string(), kind: z.enum(["temple", "care", "shop", "abandoned", "house", "capsule", "bench", "statue"]), name: z.string(), x: int, y: int, w: int, h: int, open: z.boolean().optional(), center: z.string().optional(),
  })),
  npcs: z.array(z.strictObject({ id: z.string(), name: z.string().min(1), sprite: z.string(), role: z.string().optional(), place: z.string().optional(), x: z.number(), y: z.number(), sells: z.array(z.string()).optional(), idle: z.array(z.string()).min(1) })),
  groups: z.array(z.strictObject({ id: z.string(), encounter: z.string(), x: z.number(), y: z.number(), radius: z.number().min(0) })),
  rows: z.array(z.string().regex(/^[.:,;Txro~fPs#clawWeVmnMSFhLBK]+$/)).min(1),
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
  if (!world.buildings.some((b) => b.kind === "care" && b.open)) fail("aucun centre de soin ouvert au départ");
  for (const b of world.buildings) if (b.kind === "capsule" && !world.buildings.some((c) => c.kind === "care" && c.id === b.center)) fail(`la capsule « ${b.id} » ne dessert aucun centre`);
  for (const n of world.npcs) if (!isFree(world, n) || !near(n.x, n.y)) fail(`« ${n.name} » est inaccessible`);
  for (const n of world.npcs) for (const i of n.sells ?? []) if (!Object.hasOwn(content.items, i)) fail(`« ${n.name} » vend un objet inconnu « ${i} »`);
  for (const p of world.tracks) if (!near(p.x, p.y)) fail(`les traces de pas passent par un endroit bloqué : ${p.x}, ${p.y}`);
  for (const q of content.quests) {
    for (const who of [q.giver, q.to ?? q.giver]) if (!world.npcs.some((n) => n.id === who)) fail(`la quête « ${q.name} » cherche un habitant absent : ${who}`);
    const { goal } = q;
    if (goal.type === "center" && !world.buildings.some((b) => b.id === goal.building && b.kind === "care")) fail(`la quête « ${q.name} » cherche un centre absent`);
    if (goal.type === "upgrade" && !world.buildings.some((b) => b.kind === "bench")) fail(`la quête « ${q.name} » cherche une table de sertissage absente`);
    if (goal.type === "shrine" && !world.buildings.some((b) => b.kind === "statue")) fail(`la quête « ${q.name} » cherche une statue absente`);
    if (goal.type === "shrine") for (const e of goal.encounters) if (!world.groups.some((g) => g.encounter === e)) fail(`la quête « ${q.name} » cherche un combat absent : ${e}`);
    if (goal.type === "boss" && !world.groups.some((g) => g.encounter === goal.encounter)) fail(`la quête « ${q.name} » cherche un gardien absent`);
    if (goal.type === "hunt") for (const m of goal.monsters) if (!world.groups.some((g) => content.encounters[g.encounter]!.monsters.includes(m))) fail(`la quête « ${q.name} » cherche une espèce absente : ${m}`);
    if (goal.type === "rooms" && !world.buildings.some((b) => b.id === goal.building)) fail(`la quête « ${q.name} » cherche un bâtiment absent`);
  }
  return world;
}
