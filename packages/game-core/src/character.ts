import { hasRanks, validSpells } from "./combat.ts";
import { gemPoints } from "./gems.ts";
import { nextRandom } from "./rng.ts";
import { STATS } from "./types.ts";
import type { Character, CombatState, Content, Stats } from "./types.ts";

const noStats = (): Stats => ({ vitality: 0, power: 0, initiative: 0, resistance: 0 });

export function createCharacter(
  content: Content, input: { id: string; name: string; creature: string; spells?: string[] },
): Character {
  const creature = content.creatures[input.creature];
  if (!creature) throw new Error(`Créature inconnue : ${input.creature}`);
  const spells = [...(input.spells ?? creature.starters)];
  return {
    id: input.id, name: input.name, creature: input.creature, level: 1, xp: 0, hp: creature.hp, berries: content.rules.berryStart, coins: 0, items: {}, gems: {}, bracelet: null, ores: {}, talent: null, title: null,
    spells, known: [...spells], ranks: {}, stats: noStats(), quests: {}, centers: [],
  };
}

/** Remet d'aplomb un personnage enregistré par une version plus ancienne du jeu, ou après un changement de contenu. */
export function repairCharacter(c: Character, content: Content) {
  const { rules } = content;
  const { starters } = content.creatures[c.creature]!;
  c.level = Math.min(Math.max(1, c.level), rules.maxLevel);
  // Une créature garde seulement ses propres sorts ; les points d'un sort retiré reviennent au joueur.
  const own = new Set(creatureSpells(content, c.creature).filter((s) => s.level <= c.level).map((s) => s.id));
  c.known = [...new Set([...starters, ...(c.known ?? c.spells).filter((id) => own.has(id))])];
  c.ranks = Object.fromEntries(Object.entries(c.ranks ?? {}).filter(([id]) => c.known.includes(id)));
  c.stats = { ...noStats(), ...c.stats };
  c.quests ??= {};
  c.centers ??= [];
  c.coins ??= 0;
  c.items = Object.fromEntries(Object.entries(c.items ?? {}).filter(([id, n]) => Object.hasOwn(content.items, id) && n > 0));
  c.gems = Object.fromEntries(Object.entries(c.gems ?? {}).filter(([id, n]) => Object.hasOwn(content.gems, id) && n > 0));
  c.bracelet = c.bracelet?.filter((id) => Object.hasOwn(content.gems, id)).slice(0, rules.braceletSlots) ?? null;
  c.ores = Object.fromEntries(Object.entries(c.ores ?? {}).filter(([id, n]) => Object.hasOwn(content.ores, id) && n > 0));
  if (!c.talent || !Object.hasOwn(content.talents, c.talent) || content.talents[c.talent]!.element !== content.creatures[c.creature]!.element) c.talent = null;
  c.title ??= null;
  // Trop dépensé (règles modifiées) : on rend tout plutôt que de garder un personnage impossible.
  if (statPoints(c, content) < 0) c.stats = noStats();
  if (skillPoints(c, content) < 0) { c.ranks = {}; c.known = [...starters]; }
  const equipped = c.spells.filter((id) => c.known.includes(id)).slice(0, rules.equippedSpells);
  // Un sort équipé a disparu : les places libres reviennent aux autres sorts connus.
  if (equipped.length === 0 || equipped.length < c.spells.length) for (const id of c.known) if (equipped.length < rules.equippedSpells && !equipped.includes(id)) equipped.push(id);
  c.spells = equipped;
  c.hp = Math.min(Math.max(1, c.hp), characterStats(c, content).maxHp);
}

export function characterStats(c: Character, content: Content) {
  const base = content.creatures[c.creature];
  if (!base) throw new Error(`Créature inconnue : ${c.creature}`);
  const { rules } = content;
  const bonus = (s: keyof Stats) => (c.stats[s] + gemPoints(c, s, content)) * rules.statValue[s];
  const resistance = bonus("resistance");
  return {
    element: base.element,
    maxHp: base.hp + (c.level - 1) * rules.hpPerLevel + bonus("vitality"),
    power: base.power + bonus("power"),
    initiative: base.initiative + bonus("initiative"),
    mp: base.mp ?? rules.mp,
    maxMp: base.mp ?? rules.mp,
    resistances: Object.fromEntries(Object.keys(content.elements)
      .map((e): [string, number] => [e, (base.resistances[e] ?? 0) + resistance]).filter(([, v]) => v !== 0)),
  };
}

// ---------- Points ----------

const spentStats = (c: Character) => STATS.reduce((sum, s) => sum + c.stats[s], 0);
/** Un sort appris coûte 1 point, comme chaque rang gagné. Les sorts de départ sont offerts. */
const spentSkills = (c: Character, content: Content) => {
  const { starters } = content.creatures[c.creature]!;
  const learned = c.known.filter((id) => !starters.includes(id)).length;
  return learned + Object.values(c.ranks).reduce((sum, r) => sum + r - 1, 0);
};
export const statPoints = (c: Character, content: Content) => (c.level - 1) * content.rules.statPointsPerLevel - spentStats(c);
export const skillPoints = (c: Character, content: Content) => (c.level - 1) * content.rules.skillPointsPerLevel - spentSkills(c, content);

export function spendStat(c: Character, stat: string, content: Content): boolean {
  if (!(STATS as readonly string[]).includes(stat) || statPoints(c, content) < 1) return false;
  c.stats[stat as keyof Stats]++;
  if (stat === "vitality") c.hp += content.rules.statValue.vitality;
  return true;
}
/** Place plusieurs points d'un coup : tous, ou aucun si la demande est impossible. */
export function spendStats(c: Character, plan: unknown, content: Content): boolean {
  if (typeof plan !== "object" || plan === null) return false;
  const wanted = Object.entries(plan);
  if (!wanted.every(([s, n]) => (STATS as readonly string[]).includes(s) && Number.isInteger(n) && n >= 0)) return false;
  const total = wanted.reduce((sum, [, n]) => sum + n, 0);
  if (total < 1 || total > statPoints(c, content)) return false;
  for (const [s, n] of wanted) for (let i = 0; i < n; i++) spendStat(c, s, content);
  return true;
}
/** Tous les sorts d'une créature, dans l'ordre, avec le niveau demandé. */
export function creatureSpells(content: Content, creature: string): { id: string; level: number }[] {
  const { starters, learns } = content.creatures[creature]!;
  return [...starters.map((id) => ({ id, level: 1 })), ...Object.entries(learns).map(([id, level]) => ({ id, level }))];
}

export function learnSpell(c: Character, id: string, content: Content): boolean {
  const spell = creatureSpells(content, c.creature).find((s) => s.id === id);
  if (!spell || spell.level > c.level || c.known.includes(id) || skillPoints(c, content) < 1) return false;
  c.known.push(id);
  if (c.spells.length < content.rules.equippedSpells) c.spells.push(id);
  return true;
}
export function improveSpell(c: Character, id: string, content: Content): boolean {
  const rank = c.ranks[id] ?? 1;
  if (!c.known.includes(id) || !hasRanks(content.spells[id]!) || rank >= content.rules.maxSpellRank || skillPoints(c, content) < 1) return false;
  c.ranks[id] = rank + 1;
  return true;
}
/** Rend tous les points. Le personnage retrouve ses sorts de départ. */
export function resetPoints(c: Character, content: Content) {
  c.stats = noStats();
  c.ranks = {};
  c.known = [...content.creatures[c.creature]!.starters];
  c.spells = c.spells.filter((id) => c.known.includes(id));
  for (const id of c.known) if (c.spells.length < content.rules.equippedSpells && !c.spells.includes(id)) c.spells.push(id);
  c.hp = Math.min(c.hp, characterStats(c, content).maxHp);
}
/** Change les sorts équipés, hors combat. */
export function equipSpells(c: Character, spells: string[], content: Content): boolean {
  if (!validSpells(spells, content) || !spells.every((id) => c.known.includes(id))) return false;
  c.spells = [...spells];
  return true;
}

export function healAtCenter(c: Character, content: Content) {
  c.hp = characterStats(c, content).maxHp;
}

/** Hors combat uniquement : le serveur vérifie que le personnage ne combat pas. */
export function eatBerry(c: Character, content: Content): boolean {
  const { maxHp } = characterStats(c, content);
  if (c.berries <= 0 || c.hp >= maxHp) return false;
  c.berries--;
  c.hp = Math.min(maxHp, c.hp + content.rules.berryHeal);
  return true;
}

/** Achète un objet. Refusé sans assez de pièces ou si le sac en est plein. */
export function buyItem(c: Character, id: string, content: Content): boolean {
  if (!Object.hasOwn(content.items, id)) return false;
  const item = content.items[id]!, owned = c.items[id] ?? 0;
  if (c.coins < item.price || owned >= item.max) return false;
  c.coins -= item.price;
  c.items[id] = owned + 1;
  return true;
}
/** Boit une potion, hors combat uniquement. Refusé si les PV sont déjà au maximum. */
export function useItem(c: Character, id: string, content: Content): boolean {
  const { maxHp } = characterStats(c, content);
  if (!Object.hasOwn(content.items, id) || !((c.items[id] ?? 0) > 0) || c.hp >= maxHp) return false;
  c.hp = Math.min(maxHp, c.hp + content.items[id]!.heal);
  if (--c.items[id]! === 0) delete c.items[id];
  return true;
}

export function gainXp(c: Character, amount: number, content: Content) {
  const { rules } = content;
  if (c.level >= rules.maxLevel) return;
  c.xp += amount;
  while (c.level < rules.maxLevel && c.xp >= rules.xpPerLevel * c.level) {
    c.xp -= rules.xpPerLevel * c.level;
    c.level++;
    c.hp += rules.hpPerLevel;
  }
  if (c.level >= rules.maxLevel) c.xp = 0;
}

export type Outcome = { id: string; won: boolean; hp: number; xp: number; coins: number; berry: boolean };

/** Bilan d'un combat terminé, un par joueur. Un joueur parti a perdu. Le même état donne toujours le même bilan. */
export function combatOutcomes(s: CombatState, content: Content): Outcome[] {
  if (s.phase !== "ended") throw new Error("Le combat n'est pas terminé");
  const players = s.units.filter((u) => u.side === "players");
  const sharing = players.filter((u) => !u.left).length;
  const sum = (key: "xp" | "coins") => (1 + content.rules.monsterXpPerLevel * (s.level - 1)) * s.units.reduce((n, u) => n + (u.monsterId ? content.monsters[u.monsterId]![key] : 0), 0);
  const bonus = 1 + content.rules.xpBonusPerExtraPlayer * (sharing - 1);
  // XP et pièces se partagent de la même façon : le total monte avec la taille du groupe.
  const share = (key: "xp" | "coins") => Math.floor((sum(key) * bonus) / sharing + 1e-9);
  const dice = { rng: s.rng };
  return players.map((u) => {
    const won = s.winner === "players" && !u.left;
    return {
      id: u.id,
      won,
      hp: won ? Math.max(1, u.hp) : u.maxHp,
      xp: won ? share("xp") : 0,
      coins: won ? share("coins") : 0,
      berry: won && nextRandom(dice) < content.rules.berryDropChance,
    };
  });
}

/** En cas de défaite, le serveur replace aussi le personnage au centre de soin. */
export function applyOutcome(c: Character, outcome: Outcome, content: Content) {
  c.hp = outcome.hp;
  c.coins += outcome.coins;
  if (outcome.berry) c.berries = Math.min(content.rules.berryMax, c.berries + 1);
  gainXp(c, outcome.xp, content);
}
