import type { Character, Content, Spell } from "@mmo/game-core";
import { describeSpell, rangeText } from "./text.ts";

/** Sorts accessibles aux joueurs : tous ceux que les monstres n'utilisent pas. */
export function playerSpells(content: Content): Spell[] {
  const theirs = new Set(Object.values(content.monsters).flatMap((m) => m.spells));
  return Object.values(content.spells).filter((s) => !theirs.has(s.id));
}

export const spellCards = (c: Character, content: Content) => playerSpells(content).map((s) => {
  const on = c.spells.includes(s.id);
  return `<button type="button" class="card spell ${s.element}" id="spell-${s.id}" data-spell="${s.id}" aria-pressed="${on}" ${!on && c.spells.length >= content.rules.equippedSpells ? "disabled" : ""}>
    <span class="row"><b>${s.name}</b><span class="tag">${content.elements[s.element]!.name}</span></span>
    <small>${s.ap} PA, ${rangeText(s)}</small><small>${describeSpell(s, content)}</small></button>`;
}).join("");

/** Équipe ou retire un sort. Renvoie la nouvelle liste. */
export const toggleSpell = (spells: string[], id: string, content: Content) =>
  spells.includes(id) ? spells.filter((s) => s !== id) : spells.length < content.rules.equippedSpells ? [...spells, id] : spells;
