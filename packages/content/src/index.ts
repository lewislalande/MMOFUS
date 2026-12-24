import { reachable, posKey } from "@mmo/game-core";
import type { Arena, Content, Pos, Tile } from "@mmo/game-core";
import { z } from "zod";
import arenas from "../data/arenas.json" with { type: "json" };
import creatures from "../data/creatures.json" with { type: "json" };
import elements from "../data/elements.json" with { type: "json" };
import encounters from "../data/encounters.json" with { type: "json" };
import gems from "../data/gems.json" with { type: "json" };
import items from "../data/items.json" with { type: "json" };
import monsters from "../data/monsters.json" with { type: "json" };
import ores from "../data/ores.json" with { type: "json" };
import quests from "../data/quests.json" with { type: "json" };
import rules from "../data/rules.json" with { type: "json" };
import spells from "../data/spells.json" with { type: "json" };
import talents from "../data/talents.json" with { type: "json" };

const id = z.string().regex(/^[a-z0-9-]+$/);
const count = z.int().min(0);
const positive = z.int().min(1);
const ratio = z.number().min(0).max(1);

const rulesSchema = z.strictObject({
  ap: positive, mp: count, prepSeconds: positive, turnSeconds: positive, maxPlayers: positive, maxMonsters: positive,
  equippedSpells: positive, nativeBonus: z.number().min(1), strongMultiplier: z.number().min(1), weakMultiplier: ratio,
  maxResistance: z.number().min(0).max(100), burnDamage: count, burnTurns: positive, slowMp: count, stateTurns: positive,
  collisionDamage: count, collisionMax: count, xpBonusPerExtraPlayer: ratio, maxLevel: positive, xpPerLevel: positive, hpPerLevel: count,
  statPointsPerLevel: count, skillPointsPerLevel: count,
  statValue: z.strictObject({ vitality: count, power: count, initiative: count, resistance: count }), maxSpellRank: positive, spellRankBonus: ratio, braceletSlots: positive, berryHeal: positive, berryStart: count, berryMax: count, berryDropChance: ratio,
  monsterHpPerLevel: ratio, monsterPowerPerLevel: count, monsterXpPerLevel: ratio,
});

const range = { min: count, max: count };
const ordered = (v: { min: number; max: number }) => v.min <= v.max;
const who = z.enum(["foes", "allies", "others"]).optional();
const effectSchema = z.union([
  z.strictObject({ type: z.literal("damage"), ...range, lifesteal: ratio.optional(), who }).refine(ordered, "min > max"),
  z.strictObject({ type: z.literal("heal"), ...range, who }).refine(ordered, "min > max"),
  z.strictObject({ type: z.literal("shield"), amount: positive, who }),
  z.strictObject({ type: z.literal("push"), cells: positive, who }),
  z.strictObject({ type: z.literal("burn"), who }),
  z.strictObject({ type: z.literal("soak"), who }),
  z.strictObject({ type: z.literal("slow"), mp: positive.optional(), who }),
  z.strictObject({ type: z.literal("haste"), mp: positive, who }),
  z.strictObject({ type: z.literal("stone"), rounds: positive }),
]);

const spellSchema = z.strictObject({
  id, name: z.string().min(1), element: id, ap: positive, minRange: count, maxRange: count,
  straightLine: z.boolean().default(false), area: z.enum(["single", "cross", "around"]).default("single"), radius: positive.default(1),
  perTurn: positive.optional(), everyTurns: positive.optional(), windup: z.boolean().optional(), sight: z.boolean().optional(),
  combo: z.strictObject({ on: z.enum(["burning", "soaked", "slowed", "cornered"]), damage: positive.optional(), push: positive.optional(), lifesteal: ratio.optional() }).optional(), effects: z.array(effectSchema).min(1),
}).refine((s) => s.minRange <= s.maxRange, "minRange > maxRange")
  .refine((s) => s.area !== "around" || s.maxRange === 0, "une zone autour de soi se lance sur soi")
  .refine((s) => !s.windup || s.area === "around", "une frappe annoncée est une zone autour de soi")
  .refine((s) => !s.combo || s.combo.on !== "cornered" || s.effects.some((e) => e.type === "push"), "seule une poussée bute sur un obstacle")
  .refine((s) => s.area === "single" || !s.effects.some((e) => e.type === "stone"), "un rocher vise une seule case");

const creatureFields = {
  id, name: z.string().min(1), element: id, hp: positive, initiative: count, power: count, mp: positive.optional(),
  resistances: z.record(id, z.number().max(100)),
};
const creatureSchema = z.strictObject({ ...creatureFields, starters: z.array(id).min(1), learns: z.record(id, positive) });
const monsterSchema = z.strictObject({
  ...creatureFields, ai: z.enum(["melee", "ranged", "hunter"]), spells: z.array(id).min(1), xp: count, coins: count, ore: id.optional(), ap: positive.optional(),
  perPlayer: z.strictObject({ hp: positive, upTo: positive }).optional(), shell: z.int().min(1).max(50).optional(),
  lines: z.strictObject({ start: z.string().min(1), cracked: z.string().min(1), ko: z.string().min(1) }).optional(),
});
const encounterSchema = z.strictObject({
  id, name: z.string().min(1), arena: id, level: positive, monsters: z.array(id).min(1), difficulty: z.enum(["facile", "moyenne", "difficile", "extrême"]),
  gems: z.strictObject({ ids: z.array(id).min(1), chance: ratio }).optional(), extra: z.array(id).min(1).optional(), hint: z.string().min(1).optional(), quest: z.boolean().optional(),
});
const itemSchema = z.strictObject({ id, name: z.string().min(1), heal: positive, price: positive, max: positive });
const gemSchema = z.strictObject({ id, name: z.string().min(1), stat: z.enum(["vitality", "power", "initiative", "resistance"]), points: positive, next: z.strictObject({ gem: id, ores: z.record(id, positive) }).optional() });
const oreSchema = z.strictObject({ id, name: z.string().min(1) });
const percent = z.int().min(1).max(100);
const talentSchema = z.strictObject({ id, name: z.string().min(1), element: id, effect: z.union([
  z.strictObject({ type: z.literal("burn"), turns: positive }), z.strictObject({ type: z.literal("rage"), percent, below: ratio }),
  z.strictObject({ type: z.literal("healing"), percent }), z.strictObject({ type: z.literal("firstMp"), mp: positive }),
  z.strictObject({ type: z.literal("thorns"), damage: positive }), z.strictObject({ type: z.literal("regen"), hp: positive }),
  z.strictObject({ type: z.literal("steady") }), z.strictObject({ type: z.literal("startShield"), amount: positive }),
]) });
const elementSchema = z.strictObject({ id, name: z.string().min(1), beats: z.array(id) });
const lines = z.array(z.string().min(1)).min(1);
const questSchema = z.strictObject({
  id, name: z.string().min(1), giver: id, to: id.optional(),
  goal: z.union([
    z.strictObject({ type: z.literal("rooms"), building: id, encounters: z.array(id).min(1) }), z.strictObject({ type: z.literal("points") }),
    z.strictObject({ type: z.literal("center"), building: id }), z.strictObject({ type: z.literal("travel") }), z.strictObject({ type: z.literal("upgrade") }),
    z.strictObject({ type: z.literal("hunt"), monsters: z.array(id).min(1), loot: z.record(id, z.string().min(1)).optional() }),
    z.strictObject({ type: z.literal("dungeon"), building: id, encounters: z.array(id).min(1) }),
    z.strictObject({ type: z.literal("shrine"), encounters: z.array(id).min(1), then: z.string().min(1) }),
    z.strictObject({ type: z.literal("boss"), encounter: id, loot: z.string().min(1).optional(), hidden: z.boolean().optional() }),
  ]),
  reward: z.strictObject({ xp: count, berries: count, coins: count, bracelet: z.boolean().optional(), gems: z.array(id).optional(), title: z.string().min(1).optional() }), objective: z.string().min(1), back: z.string().min(1), offer: lines, reminder: lines, thanks: lines,
});
const arenaSchema = z.strictObject({ id, theme: z.enum(["blight", "house", "forest", "cave", "lake", "mountain", "volcano", "incubator"]).default("blight"), rows: z.array(z.string().regex(/^[.#oPM]+$/)).min(1) });

function index<T extends { id: string }>(kind: string, items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) {
    if (Object.hasOwn(out, item.id)) throw new Error(`${kind} : identifiant en double « ${item.id} »`);
    out[item.id] = item;
  }
  return out;
}

/** `.` sol, `#` rocher, `o` trou, `P` départ joueur, `M` départ monstre. */
function parseArena(input: z.infer<typeof arenaSchema>, players: number, foes: number): Arena {
  const fail = (why: string): never => { throw new Error(`Arène « ${input.id} » : ${why}`); };
  const width = input.rows[0]!.length;
  if (input.rows.some((r) => r.length !== width)) fail("lignes de longueurs différentes");
  const playerStarts: Pos[] = [];
  const monsterStarts: Pos[] = [];
  const tiles = input.rows.map((row, y) => [...row].map((char, x): Tile => {
    if (char === "P") playerStarts.push({ x, y });
    if (char === "M") monsterStarts.push({ x, y });
    return char === "#" ? "rock" : char === "o" ? "hole" : "floor";
  }));
  const arena = { id: input.id, theme: input.theme, width, height: input.rows.length, tiles, playerStarts, monsterStarts };
  if (playerStarts.length < players) fail(`il faut ${players} départs de joueurs`);
  if (monsterStarts.length < foes) fail(`il faut ${foes} départs de monstres`);
  const paths = reachable(arena, playerStarts[0]!, []);
  if (![...playerStarts, ...monsterStarts].every((p) => paths.has(posKey(p)))) fail("un départ est inaccessible");
  return arena;
}

export type RawContent = Record<"rules" | "elements" | "spells" | "creatures" | "monsters" | "arenas" | "encounters" | "quests" | "items" | "gems" | "ores" | "talents", unknown>;
export const rawContent: RawContent = { rules, elements, spells, creatures, monsters, arenas, encounters, quests, items, gems, ores, talents };

/** Vérifie tout le contenu. Une erreur empêche le démarrage au lieu de casser une partie. */
export function loadContent(raw: RawContent = rawContent): Content {
  const r = rulesSchema.parse(raw.rules);
  const content: Content = {
    rules: r,
    elements: index("Éléments", z.array(elementSchema).parse(raw.elements)),
    spells: index("Sorts", z.array(spellSchema).parse(raw.spells)),
    creatures: index("Créatures", z.array(creatureSchema).parse(raw.creatures)),
    monsters: index("Monstres", z.array(monsterSchema).parse(raw.monsters)),
    encounters: index("Rencontres", z.array(encounterSchema).parse(raw.encounters)),
    items: index("Objets", z.array(itemSchema).parse(raw.items)),
    gems: index("Gemmes", z.array(gemSchema).parse(raw.gems)),
    ores: index("Minerais", z.array(oreSchema).parse(raw.ores)),
    talents: index("Talents", z.array(talentSchema).parse(raw.talents)),
    quests: z.array(questSchema).parse(raw.quests),
    arenas: index("Arènes", z.array(arenaSchema).parse(raw.arenas).map((a) => parseArena(a, r.maxPlayers, r.maxMonsters))),
  };
  const known = (table: object, ref: string, where: string) => {
    if (!Object.hasOwn(table, ref)) throw new Error(`${where} : référence inconnue « ${ref} »`);
  };
  for (const e of Object.values(content.elements)) e.beats.forEach((b) => known(content.elements, b, e.name));
  for (const s of Object.values(content.spells)) known(content.elements, s.element, s.name);
  for (const c of [...Object.values(content.creatures), ...Object.values(content.monsters)]) {
    known(content.elements, c.element, c.name);
    Object.keys(c.resistances).forEach((e) => known(content.elements, e, c.name));
  }
  for (const t of Object.values(content.talents)) known(content.elements, t.element, t.name);
  for (const c of Object.values(content.creatures)) if (!Object.values(content.talents).some((t) => t.element === c.element)) throw new Error(`${c.name} : aucun talent pour cet élément`);
  for (const m of Object.values(content.monsters)) if (m.ore) known(content.ores, m.ore, m.name);
  for (const g of Object.values(content.gems)) if (g.next) for (const [table, ids] of [[content.gems, [g.next.gem]], [content.ores, Object.keys(g.next.ores)]] as const) ids.forEach((x) => known(table, x, g.name));
  for (const m of Object.values(content.monsters)) m.spells.forEach((s) => known(content.spells, s, m.name));
  for (const c of Object.values(content.creatures)) {
    const own = [...c.starters, ...Object.keys(c.learns)];
    own.forEach((s) => known(content.spells, s, c.name));
    if (new Set(own).size !== own.length) throw new Error(`${c.name} : sort en double`);
    if (Object.values(c.learns).some((level) => level < 2 || level > r.maxLevel)) throw new Error(`${c.name} : niveau d'apprentissage impossible`);
    if (c.starters.length > r.equippedSpells) throw new Error(`${c.name} : trop de sorts de départ`);
  }
  index("Quêtes", content.quests);
  for (const q of content.quests) {
    if (q.goal.type === "rooms") q.goal.encounters.forEach((e) => known(content.encounters, e, q.name));
    if (q.goal.type === "hunt") for (const m of [...q.goal.monsters, ...Object.keys(q.goal.loot ?? {})]) known(content.monsters, m, q.name);
    q.reward.gems?.forEach((g) => known(content.gems, g, q.name));
    if (q.goal.type === "boss") known(content.encounters, q.goal.encounter, q.name);
  }
  for (const e of Object.values(content.encounters)) {
    known(content.arenas, e.arena, e.name);
    e.extra?.forEach((m) => known(content.monsters, m, e.name));
    e.gems?.ids.forEach((g) => known(content.gems, g, e.name));
    e.monsters.forEach((m) => known(content.monsters, m, e.name));
    if (e.monsters.length > r.maxMonsters) throw new Error(`${e.name} : trop de monstres`);
  }
  return content;
}
export { loadInteriors, loadWorld } from "./world.ts";
