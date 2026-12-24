import { act } from "./combat.ts";
import type { CombatState, Content, Pos } from "./types.ts";

export type Preview = {
  unit: string; damageMin: number; damageMax: number; healMin: number; healMax: number; shield: number;
  knockout: "no" | "maybe" | "yes";
  /** Un enchaînement est compté dans ces chiffres. */
  combo: boolean;
};

/**
 * Résultat attendu d'un sort. Il est joué sur deux copies, avec le tirage le plus bas puis le plus haut :
 * l'aperçu suit donc exactement les vraies règles (poussée, collision, bouclier) sans révéler le hasard.
 */
export function previewCast(s: CombatState, content: Content, unitId: string, spellId: string, target: Pos): Preview[] | null {
  const spell = content.spells[spellId];
  if (!spell) return null;
  const out = new Map<string, Preview>();
  for (const bound of ["min", "max"] as const) {
    const effects = spell.effects.map((e) => ("min" in e ? { ...e, min: e[bound], max: e[bound] } : e));
    const fixed = { ...content, spells: { ...content.spells, [spellId]: { ...spell, effects } } };
    const copy = structuredClone(s);
    const result = act(copy, fixed, unitId, { type: "cast", spell: spellId, target });
    if (!result.ok) return null;
    for (const e of result.events) {
      if (e.type === "turnStarted") break;
      if (e.type !== "damaged" && e.type !== "healed" && e.type !== "shielded" && e.type !== "knockedOut" && e.type !== "combo") continue;
      let p = out.get(e.unit);
      if (!p) out.set(e.unit, p = { unit: e.unit, damageMin: 0, damageMax: 0, healMin: 0, healMax: 0, shield: 0, knockout: "no", combo: false });
      if (e.type === "damaged") p[bound === "min" ? "damageMin" : "damageMax"] += e.amount;
      else if (e.type === "healed") p[bound === "min" ? "healMin" : "healMax"] += e.amount;
      else if (e.type === "shielded") p.shield = e.amount;
      else if (e.type === "combo") p.combo = true;
      else p.knockout = bound === "min" ? "yes" : p.knockout === "yes" ? "yes" : "maybe";
    }
  }
  return [...out.values()];
}
