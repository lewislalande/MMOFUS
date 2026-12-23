import { nextRandom } from "./rng.ts";
import type { Character, CombatState, Content } from "./types.ts";

export function createCharacter(
  content: Content, input: { id: string; name: string; creature: string; spells: string[] },
): Character {
  const creature = content.creatures[input.creature];
  if (!creature) throw new Error(`Créature inconnue : ${input.creature}`);
  return { ...input, spells: [...input.spells], level: 1, xp: 0, hp: creature.hp, berries: content.rules.berryStart };
}

export function characterStats(c: Character, content: Content) {
  const base = content.creatures[c.creature];
  if (!base) throw new Error(`Créature inconnue : ${c.creature}`);
  return {
    element: base.element,
    maxHp: base.hp + (c.level - 1) * content.rules.hpPerLevel,
    power: base.power + (c.level - 1) * content.rules.powerPerLevel,
    initiative: base.initiative,
    mp: base.mp ?? content.rules.mp,
    maxMp: base.mp ?? content.rules.mp,
    resistances: base.resistances,
  };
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

export type Outcome = { id: string; won: boolean; hp: number; xp: number; berry: boolean };

/** Bilan d'un combat terminé, un par joueur. Un joueur parti a perdu. Le même état donne toujours le même bilan. */
export function combatOutcomes(s: CombatState, content: Content): Outcome[] {
  if (s.phase !== "ended") throw new Error("Le combat n'est pas terminé");
  const players = s.units.filter((u) => u.side === "players");
  const sharing = players.filter((u) => !u.left).length;
  const total = (1 + content.rules.monsterXpPerLevel * (s.level - 1)) * s.units.reduce((sum, u) => sum + (u.monsterId ? content.monsters[u.monsterId]!.xp : 0), 0);
  const bonus = 1 + content.rules.xpBonusPerExtraPlayer * (sharing - 1);
  const dice = { rng: s.rng };
  return players.map((u) => {
    const won = s.winner === "players" && !u.left;
    return {
      id: u.id,
      won,
      hp: won ? Math.max(1, u.hp) : u.maxHp,
      xp: won ? Math.floor((total * bonus) / sharing + 1e-9) : 0,
      berry: won && nextRandom(dice) < content.rules.berryDropChance,
    };
  });
}

/** En cas de défaite, le serveur replace aussi le personnage au centre de soin. */
export function applyOutcome(c: Character, outcome: Outcome, content: Content) {
  c.hp = outcome.hp;
  if (outcome.berry) c.berries = Math.min(content.rules.berryMax, c.berries + 1);
  gainXp(c, outcome.xp, content);
}
