import { characterStats } from "./character.ts";
import type { Character, Content, Stat } from "./types.ts";

/** Points de caractéristique donnés par les gemmes serties. */
export const gemPoints = (c: Character, stat: Stat, content: Content) =>
  (c.bracelet ?? []).reduce((sum, id) => sum + (content.gems[id]!.stat === stat ? content.gems[id]!.points : 0), 0);

export function giveGem(c: Character, id: string) { c.gems[id] = (c.gems[id] ?? 0) + 1; }

/** Sertit une gemme du sac dans le premier emplacement libre du bracelet. */
export function setGem(c: Character, id: string, content: Content): boolean {
  if (!c.bracelet || c.bracelet.length >= content.rules.braceletSlots || !Object.hasOwn(content.gems, id) || !((c.gems[id] ?? 0) > 0)) return false;
  if (--c.gems[id]! === 0) delete c.gems[id];
  c.bracelet.push(id);
  return true;
}
/** Retire une gemme : elle retourne dans le sac, intacte. */
export function takeGem(c: Character, slot: number, content: Content): boolean {
  const id = c.bracelet?.[slot];
  if (!id) return false;
  c.bracelet!.splice(slot, 1);
  giveGem(c, id);
  c.hp = Math.min(c.hp, characterStats(c, content).maxHp);
  return true;
}
/** Un gardien vaincu laisse parfois une gemme, à ceux qui ont de quoi la porter. `roll` : tirage entre 0 et 1. */
export function winGem(c: Character, encounter: string, content: Content, roll: number): string | null {
  const drop = content.encounters[encounter]!.gems;
  if (!c.bracelet || !drop || roll >= drop.chance) return null;
  const id = drop.ids[Math.floor((roll / drop.chance) * drop.ids.length)]!;
  giveGem(c, id);
  return id;
}
