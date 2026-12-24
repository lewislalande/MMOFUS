import { createRoamer, currentQuest, withGates } from "@mmo/game-core";
import type { Building, Character, Content, Interior, Roamer, World } from "@mmo/game-core";
import { placeId } from "@mmo/protocol";

/** Un lieu où l'on se croise : le monde, ou l'intérieur d'un bâtiment. Chacun a ses monstres. */
export class Place {
  /** Chaîne vide pour le monde. */
  readonly id: string;
  readonly interior: Interior | null;
  /** Le bâtiment du monde par lequel on entre et on sort. */
  readonly building: Building | null;
  world: World;
  readonly roamers: Roamer[];
  /** Groupes absents, avec leur heure de retour. */
  readonly away = new Map<string, number>();
  readonly cleared: Set<string>;
  /** Depuis quand plus personne n'est à l'intérieur ; 0 tant qu'il y a quelqu'un. */
  emptySince = 0;

  constructor(world: World, inside?: { id: string; interior: Interior; building: Building; cleared: Iterable<string> }) {
    this.id = inside?.id ?? "";
    this.interior = inside?.interior ?? null;
    this.building = inside?.building ?? null;
    this.cleared = new Set(inside?.cleared);
    this.world = inside ? withGates(inside.interior, this.cleared) : world;
    this.roamers = world.groups.filter((g) => !this.cleared.has(g.id)).map(createRoamer);
  }

  /** Nom d'un groupe dans l'état partagé, unique entre tous les lieux. */
  key(r: Roamer) { return this.id ? `${this.id}/${r.id}` : r.id; }

  /** Un groupe vaincu à l'intérieur ne revient pas, et ouvre le passage qu'il gardait. */
  clear(group: string) {
    this.cleared.add(group);
    this.world = withGates(this.interior!, this.cleared);
  }
}

/** Le lieu où mène cette porte pour ce joueur : partagé, à lui seul, ou à son groupe. */
export const placeFor = (interior: Interior, building: Building, player: string, party: string | null) =>
  placeId(interior.id, building.id, interior.private === "player" ? player : interior.private === "party" ? party ?? player : "");

/** Groupes déjà vaincus quand un joueur revient dans une bâtisse de quête. Sans quête en cours, elle est vide. */
export function clearedRooms(hero: Character, interior: Interior, building: Building, content: Content): string[] {
  if (interior.private !== "player") return [];
  const now = currentQuest(hero, content);
  const goal = now?.quest.goal;
  const left = now?.status === "active" && goal?.type === "rooms" && goal.building === building.id ? goal.encounters.slice(hero.quests[now.quest.id]!.step) : [];
  return interior.world.groups.filter((g) => !left.includes(g.encounter)).map((g) => g.id);
}
