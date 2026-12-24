import type { Pos } from "./types.ts";
import { randomInt, nextRandom } from "./rng.ts";

/** Bâtiments du monde, puis ce que l'on trouve à l'intérieur. */
export type BuildingKind = "temple" | "care" | "shop" | "abandoned" | "house" | "capsule" | "bench" | "statue" | "dungeon" | "exit" | "basin" | "altar" | "nest" | "hearth";
export type Building = { id: string; kind: BuildingKind; name: string; x: number; y: number; w: number; h: number;
  /** Centre de soin ouvert à tous dès le départ. */
  open?: boolean | undefined;
  /** Pour une capsule : le centre de soin qu'elle dessert. */
  center?: string | undefined;
  /** Intérieur où mène sa porte. */
  interior?: string | undefined;
};
/** Partie nommée de la carte. La première qui contient un point l'emporte. */
export type Zone = { id: string; name: string; x: number; y: number; w: number; h: number; /** Les monstres n'y entrent pas. */ safe: boolean };
export type Npc = { id: string; name: string; sprite: string; /** Métier, puis où le trouver, pour les textes d'aide. */ role?: string | undefined; place?: string | undefined; x: number; y: number; /** Objets vendus. */ sells?: string[]; idle: string[] };
export type GroupSpawn = { id: string; encounter: string; x: number; y: number; radius: number };
export type Terrain = "grass" | "path" | "blight" | "road" | "tree" | "deadTree" | "ruin" | "rubble" | "acid" | "forest" | "pine" | "stump" | "rock" | "cave" | "shore" | "sand" | "water" | "willow" | "reed" | "fog" | "scree" | "snow" | "cliff" | "snowPine" | "fir" | "ash" | "lava" | "basalt" | "charred" | "plank" | "tile" | "rug" | "wall" | "shelf" | "table" | "bed" | "jar" | "debris" | "pillar" | "plate" | "plateWall" | "eggs" | "tank";

/** Coordonnées en tuiles ; une position est le point au sol d'un personnage. */
export type World = {
  name: string;
  width: number;
  height: number;
  terrain: Terrain[][];
  solid: boolean[][];
  spawn: Pos;
  zones: Zone[];
  /** Traces de pas à suivre, de point en point. */
  tracks: Pos[];
  buildings: Building[];
  groups: GroupSpawn[];
  npcs: Npc[];
};

/** Passage fermé tant que ce groupe de monstres n'est pas vaincu. */
export type Gate = { x: number; y: number; w: number; h: number; group: string };
/** Intérieur d'un bâtiment : une petite carte à part. */
export type Interior = {
  id: string;
  world: World;
  gates: Gate[];
  /** Une copie par joueur, ou par groupe de joueurs. Absent : le même lieu pour tous. */
  private?: "player" | "party" | undefined;
  /** Quête à avoir acceptée pour entrer. */
  needs?: string | undefined;
  /** Combats sans chronomètre, avec des conseils. */
  calm?: boolean | undefined;
  /** Après une défaite, on se réveille à l'entrée, à l'intérieur. */
  stay?: boolean | undefined;
  /** Les combats s'adaptent au nombre de joueurs présents. */
  scale?: boolean | undefined;
};
/** Copie d'une carte, avec ses passages encore fermés. `cleared` : groupes vaincus. */
export function withGates(i: Interior, cleared: Iterable<string>): World {
  const done = new Set(cleared), solid = i.world.solid.map((row) => [...row]);
  for (const g of i.gates) if (!done.has(g.group)) for (let y = g.y; y < g.y + g.h; y++) for (let x = g.x; x < g.x + g.w; x++) solid[y]![x] = true;
  return { ...i.world, solid };
}

export const WORLD_TICK_MS = 50;
export const WALK_SPEED = 5;
export const GROUP_SPEED = 1.2;
/** Demi-largeur du corps au sol. */
export const BODY = 0.3;

const WALKABLE = new Set<Terrain>(["grass", "path", "blight", "road", "forest", "cave", "shore", "sand", "scree", "snow", "ash", "plank", "tile", "rug", "plate"]);
export const isSolidTerrain = (t: Terrain) => !WALKABLE.has(t);

/** Devant la porte d'un bâtiment, ou devant un meuble. Une sortie percée dans le mur du bas s'aborde par le haut. */
export const doorOf = (b: Building): Pos => ({ x: b.x + b.w / 2, y: b.kind === "exit" && b.y > 0 ? b.y - 0.5 : b.y + b.h + 0.5 });

const inside = (z: Zone, p: Pos, margin = 0) =>
  p.x > z.x - margin && p.x < z.x + z.w + margin && p.y > z.y - margin && p.y < z.y + z.h + margin;
export const zoneAt = (w: World, p: Pos): Zone | undefined => w.zones.find((z) => inside(z, p));
export const inSafeZone = (w: World, p: Pos, margin = 0) => w.zones.some((z) => z.safe && inside(z, p, margin));

/** Centres de soin que ce personnage peut utiliser. */
export const openCenters = (w: World, centers: string[]): Building[] =>
  w.buildings.filter((b) => b.kind === "care" && (b.open || centers.includes(b.id)));
/** Le bâtiment dont la porte est la plus proche. */
export function nearestDoor(buildings: Building[], p: Pos): Building | undefined {
  const far = (b: Building) => Math.hypot(doorOf(b).x - p.x, doorOf(b).y - p.y);
  return [...buildings].sort((a, b) => far(a) - far(b))[0];
}

export function isFree(w: World, p: Pos): boolean {
  for (const x of [p.x - BODY, p.x + BODY]) {
    for (const y of [p.y - BODY, p.y + BODY]) {
      if (w.solid[Math.floor(y)]?.[Math.floor(x)] !== false) return false;
    }
  }
  return true;
}

/** Un pas de déplacement libre. Utilisé tel quel par le serveur et par le navigateur, qui anticipe. */
export function walk(w: World, from: Pos, dir: Pos, speed: number, ms = WORLD_TICK_MS): Pos {
  const length = Math.hypot(dir.x, dir.y);
  if (!Number.isFinite(length) || length < 0.01) return { x: from.x, y: from.y };
  const step = (speed * ms) / 1000 / Math.max(1, length);
  const next = { x: from.x, y: from.y };
  // Un axe après l'autre : on glisse le long des murs au lieu de rester collé.
  const alongX = { x: next.x + dir.x * step, y: next.y };
  if (isFree(w, alongX)) next.x = alongX.x;
  const alongY = { x: next.x, y: next.y + dir.y * step };
  if (isFree(w, alongY)) next.y = alongY.y;
  return next;
}

export type Roamer = GroupSpawn & { home: Pos; target: Pos | null; waitMs: number };
export const createRoamer = (spawn: GroupSpawn): Roamer =>
  ({ ...spawn, home: { x: spawn.x, y: spawn.y }, target: null, waitMs: 0 });

/** Les monstres se promènent autour de leur point d'attache et n'entrent jamais dans un lieu sûr. */
export function roam(w: World, r: Roamer, dice: { rng: number }, ms = WORLD_TICK_MS) {
  if (r.waitMs > 0) { r.waitMs -= ms; return; }
  if (!r.target) {
    const angle = nextRandom(dice) * Math.PI * 2;
    const far = nextRandom(dice) * r.radius;
    r.target = { x: r.home.x + Math.cos(angle) * far, y: r.home.y + Math.sin(angle) * far };
  }
  const dir = { x: r.target.x - r.x, y: r.target.y - r.y };
  const left = Math.hypot(dir.x, dir.y);
  const next = left < 0.1 ? r : walk(w, r, { x: dir.x / left, y: dir.y / left }, GROUP_SPEED, ms);
  if (left < 0.1 || (next.x === r.x && next.y === r.y) || inSafeZone(w, next, 1)) {
    r.target = null;
    r.waitMs = randomInt(dice, 800, 3500);
    return;
  }
  r.x = next.x;
  r.y = next.y;
}
