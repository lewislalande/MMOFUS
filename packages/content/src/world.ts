import { doorOf, isFree, isSolidTerrain, reachable, posKey } from "@mmo/game-core";
import type { Content, Interior, Pos, Terrain, World } from "@mmo/game-core";
import { z } from "zod";
import rawInteriors from "../data/interiors.json" with { type: "json" };
import raw from "../data/world.json" with { type: "json" };

const LEGEND: Record<string, Terrain> = {
  ".": "grass", ":": "path", ",": "blight", ";": "road", T: "tree", x: "deadTree", r: "ruin", o: "rubble", "~": "acid", f: "forest", P: "pine", s: "stump", "#": "rock", c: "cave",
  l: "shore", a: "sand", w: "water", W: "willow", e: "reed", V: "fog", m: "scree", n: "snow", M: "cliff", S: "snowPine", F: "fir", h: "ash", L: "lava", B: "basalt", K: "charred",
  _: "plank", "=": "tile", y: "rug", H: "wall", q: "shelf", t: "table", v: "bed", j: "jar", d: "debris", Y: "pillar", z: "plate", Z: "plateWall", u: "eggs", X: "tank",
};
const int = z.int().min(0);
const point = { x: z.number(), y: z.number() };
const buildings = z.array(z.strictObject({
  id: z.string(), kind: z.enum(["temple", "care", "shop", "abandoned", "house", "capsule", "bench", "statue", "dungeon", "exit", "basin", "altar", "nest", "hearth"]), name: z.string(),
  x: int, y: int, w: int, h: int, open: z.boolean().optional(), center: z.string().optional(), interior: z.string().optional(),
}));
const npcs = z.array(z.strictObject({ id: z.string(), name: z.string().min(1), sprite: z.string(), role: z.string().optional(), place: z.string().optional(), ...point, sells: z.array(z.string()).optional(), idle: z.array(z.string()).min(1) }));
const groups = z.array(z.strictObject({ id: z.string(), encounter: z.string(), ...point, radius: z.number().min(0) }));
const rows = z.array(z.string().refine((r) => [...r].every((c) => Object.hasOwn(LEGEND, c)), "case inconnue")).min(1);
const schema = z.strictObject({
  name: z.string().min(1),
  spawn: z.strictObject(point),
  zones: z.array(z.strictObject({ id: z.string(), name: z.string().min(1), x: int, y: int, w: int, h: int, safe: z.boolean() })).min(1),
  tracks: z.array(z.strictObject(point)).default([]),
  buildings, npcs, groups, rows,
});
const interiorSchema = z.strictObject({
  id: z.string(), spawn: z.strictObject(point), buildings, npcs, groups, rows,
  gates: z.array(z.strictObject({ x: int, y: int, w: int, h: int, group: z.string() })),
  private: z.enum(["player", "party"]).optional(), needs: z.string().optional(), calm: z.boolean().optional(), stay: z.boolean().optional(), scale: z.boolean().optional(),
});

/** Construit une carte et vérifie que tout ce qui compte est accessible à pied. */
function build(content: Content, data: Omit<World, "width" | "height" | "terrain" | "solid"> & { rows: string[] }, fail: (why: string) => never) {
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
  const near = (p: Pos) => paths.has(posKey({ x: Math.floor(p.x), y: Math.floor(p.y) }));
  for (const g of world.groups) {
    if (!Object.hasOwn(content.encounters, g.encounter)) fail(`rencontre inconnue « ${g.encounter} »`);
    if (!isFree(world, g) || !near(g)) fail(`le groupe « ${g.id} » est inaccessible`);
  }
  for (const b of world.buildings) if (!near(doorOf(b))) fail(`l'entrée de « ${b.id} » est bloquée`);
  for (const n of world.npcs) if (!isFree(world, n) || !near(n)) fail(`« ${n.name} » est inaccessible`);
  for (const n of world.npcs) for (const i of n.sells ?? []) if (!Object.hasOwn(content.items, i)) fail(`« ${n.name} » vend un objet inconnu « ${i} »`);
  return { world, near };
}

/** Vérifie la carte : dimensions, rencontres connues, et tout ce qui compte est accessible à pied. */
export function loadWorld(content: Content, input: unknown = raw): World {
  const data = schema.parse(input);
  const fail = (why: string): never => { throw new Error(`Carte « ${data.name} » : ${why}`); };
  const { world, near } = build(content, data, fail);
  if (!world.buildings.some((b) => b.kind === "care" && b.open)) fail("aucun centre de soin ouvert au départ");
  for (const b of world.buildings) if (b.kind === "capsule" && !world.buildings.some((c) => c.kind === "care" && c.id === b.center)) fail(`la capsule « ${b.id} » ne dessert aucun centre`);
  for (const p of world.tracks) if (!near(p)) fail(`les traces de pas passent par un endroit bloqué : ${p.x}, ${p.y}`);
  for (const q of content.quests) {
    for (const who of [q.giver, q.to ?? q.giver]) if (!world.npcs.some((n) => n.id === who)) fail(`la quête « ${q.name} » cherche un habitant absent : ${who}`);
    const { goal } = q;
    if (goal.type === "center" && !world.buildings.some((b) => b.id === goal.building && b.kind === "care")) fail(`la quête « ${q.name} » cherche un centre absent`);
    if (goal.type === "upgrade" && !world.buildings.some((b) => b.kind === "bench")) fail(`la quête « ${q.name} » cherche une table de sertissage absente`);
    if (goal.type === "shrine" && !world.buildings.some((b) => b.kind === "statue")) fail(`la quête « ${q.name} » cherche une statue absente`);
    if (goal.type === "shrine") for (const e of goal.encounters) if (!world.groups.some((g) => g.encounter === e)) fail(`la quête « ${q.name} » cherche un combat absent : ${e}`);
    if (goal.type === "boss" && !world.groups.some((g) => g.encounter === goal.encounter)) fail(`la quête « ${q.name} » cherche un gardien absent`);
    if (goal.type === "hunt") for (const m of goal.monsters) if (!world.groups.some((g) => content.encounters[g.encounter]!.monsters.includes(m))) fail(`la quête « ${q.name} » cherche une espèce absente : ${m}`);
    if ((goal.type === "rooms" || goal.type === "dungeon") && !world.buildings.some((b) => b.id === goal.building)) fail(`la quête « ${q.name} » cherche un bâtiment absent`);
  }
  return world;
}

/** Les intérieurs, par identifiant. Vérifie aussi que chaque porte du monde mène quelque part, et que chaque quête d'intérieur y trouve ses combats. */
export function loadInteriors(content: Content, world: World, input: unknown = rawInteriors): Record<string, Interior> {
  const out: Record<string, Interior> = {};
  for (const { id, gates, private: owner, needs, calm, stay, scale, ...map } of z.array(interiorSchema).parse(input)) {
    const fail = (why: string): never => { throw new Error(`Intérieur « ${id} » : ${why}`); };
    if (Object.hasOwn(out, id)) fail("identifiant en double");
    const size = { w: map.rows[0]!.length, h: map.rows.length };
    const inside = build(content, { ...map, name: id, zones: [{ id, name: id, x: 0, y: 0, ...size, safe: false }], tracks: [] }, fail).world;
    if (!inside.buildings.some((b) => b.kind === "exit")) fail("aucune sortie");
    for (const g of gates) if (!inside.groups.some((x) => x.id === g.group)) fail(`un passage attend un groupe absent : ${g.group}`);
    if (inside.groups.length > 0 && !owner) fail("un lieu partagé n'a pas de monstres");
    if (needs && !content.quests.some((q) => q.id === needs)) fail(`quête inconnue « ${needs} »`);
    out[id] = { id, world: inside, gates, private: owner, needs, calm, stay, scale };
  }
  for (const b of world.buildings) if (b.interior && !Object.hasOwn(out, b.interior)) throw new Error(`« ${b.id} » mène à un intérieur inconnu : ${b.interior}`);
  for (const { name, goal } of content.quests) {
    if (goal.type !== "rooms" && goal.type !== "dungeon") continue;
    const inside = out[world.buildings.find((b) => b.id === goal.building)?.interior ?? ""];
    for (const e of goal.encounters) if (!inside?.world.groups.some((g) => g.encounter === e)) throw new Error(`La quête « ${name} » cherche un combat absent de l'intérieur : ${e}`);
  }
  return out;
}
