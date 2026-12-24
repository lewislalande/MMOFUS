import { creatureSpells } from "@mmo/game-core";
import type { Character, Content, Spell } from "@mmo/game-core";
import { describeSpell, rangeText } from "./text.ts";

/** Les sorts de cette créature, avec le niveau demandé pour chacun. */
export const ownSpells = (content: Content, creature: string): { spell: Spell; level: number }[] =>
  creatureSpells(content, creature).map(({ id, level }) => ({ spell: content.spells[id]!, level }));

/** Cartes de l'entraînement : un sort s'y débloque tout seul au niveau voulu. */
export const spellCards = (c: Character, content: Content) => ownSpells(content, c.creature).map(({ spell: s, level }) => {
  const on = c.spells.includes(s.id), locked = level > c.level;
  return `<button type="button" class="card spell ${s.element}" id="spell-${s.id}" data-spell="${s.id}" aria-pressed="${on}" ${locked || (!on && c.spells.length >= content.rules.equippedSpells) ? "disabled" : ""}>
    <span class="row"><b>${s.name}</b><span class="tag">${locked ? `Niveau ${level}` : content.elements[s.element]!.name}</span></span>
    <small>${s.ap} PA, ${rangeText(s)}</small><small>${describeSpell(s, content)}</small></button>`;
}).join("");

/** Équipe ou retire un sort. Renvoie la nouvelle liste. */
export const toggleSpell = (spells: string[], id: string, content: Content) =>
  spells.includes(id) ? spells.filter((s) => s !== id) : spells.length < content.rules.equippedSpells ? [...spells, id] : spells;
