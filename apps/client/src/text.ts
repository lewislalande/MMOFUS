import { rankBonus } from "@mmo/game-core";
import type { Combo, CombatEvent, CombatState, Content, Refusal, Spell, Talent } from "@mmo/game-core";

export const REFUSALS: Partial<Record<Refusal, string>> = {
  "unreachable": "Cette case est inaccessible.",
  "not-enough-mp": "Pas assez de PM pour aller si loin.",
  "not-enough-ap": "Pas assez de PA pour ce sort.",
  "out-of-range": "Cette case est hors de portée.",
  "not-in-line": "Ce sort se lance en ligne droite.",
  "no-line-of-sight": "Un obstacle bloque la vue.",
  "no-target": "Il faut viser un combattant.",
  "cell-taken": "Cette case est déjà prise.",
  "invalid-cell": "On ne peut pas viser cette case.",
  "cast-limit": "Ce sort ne peut plus être lancé ce tour.",
  "cooldown": "Ce sort n'est pas encore prêt.",
  "invalid-start": "Choisis une case de départ libre.",
};

/** L'état dont profite un enchaînement, dit d'une cible. */
export const STATES: Record<Combo["on"], string> = { burning: "en feu", soaked: "trempée", slowed: "ralentie", cornered: "poussée contre un obstacle" };
function describeCombo({ on, damage, push, lifesteal }: Combo): string {
  const gains = [damage ? `+${damage} % de dégâts` : "", push ? `repoussée de ${push} cases` : "", lifesteal ? "tous les dégâts te soignent" : ""].filter(Boolean);
  return `Bonus sur une cible ${STATES[on]} : ${gains.join(", ")}`;
}
export function describeSpell(spell: Spell, content: Content, rank = 1): string {
  const up = (n: number) => Math.floor(n * rankBonus(content, rank) + 1e-9);
  const parts = spell.effects.map((e) => {
    switch (e.type) {
      case "damage": return `${up(e.min)}–${up(e.max)} dégâts${e.lifesteal ? ", la moitié te soigne" : ""}${e.who === "foes" ? " aux ennemis" : e.who === "others" ? " à tous les autres, alliés compris" : ""}`;
      case "heal": return `rend ${up(e.min)}–${up(e.max)} PV${spell.area === "around" ? " aux alliés et à toi" : ""}`;
      case "shield": return `bouclier de ${up(e.amount)}`;
      case "push": return `repousse de ${e.cells} cases`;
      case "burn": return `brûle (${content.rules.burnDamage} PV pendant ${content.rules.burnTurns} tours)`;
      case "soak": return `trempe la cible (${content.rules.stateTurns} tours)`;
      case "slow": return `retire ${e.mp ?? content.rules.slowMp} PM au prochain tour`;
      case "haste": return `donne ${e.mp} PM, tout de suite pour toi, au prochain tour pour un allié`;
      case "stone": return `pose un rocher sur une case libre pendant ${e.rounds} tours, même derrière un ennemi`;
    }
  });
  if (spell.area === "cross") parts.push("zone en croix");
  if (spell.straightLine) parts.push("en ligne droite");
  if (spell.windup) parts.push("annoncé un tour avant");
  if (spell.perTurn) parts.push(`${spell.perTurn} fois par tour`);
  if (spell.everyTurns) parts.push(`1 fois tous les ${spell.everyTurns} tours`);
  return parts.join(", ") + (spell.combo ? `. ${describeCombo(spell.combo)}` : "");
}
export function describeTalent({ effect: e }: Talent, content: Content): string {
  switch (e.type) {
    case "burn": return `Tes brûlures durent ${content.rules.burnTurns + e.turns} tours au lieu de ${content.rules.burnTurns}`;
    case "rage": return `+${e.percent} % de dégâts quand il te reste moins de ${e.below * 100} % de tes PV`;
    case "healing": return `Tes sorts de soin rendent ${e.percent} % de PV en plus`;
    case "firstMp": return `+${e.mp} PM à ton premier tour`;
    case "thorns": return `Qui te frappe au contact perd ${e.damage} PV`;
    case "regen": return `Tu récupères ${e.hp} PV au début de chaque tour, en combat`;
    case "steady": return "Rien ne peut te pousser";
    case "startShield": return `Tu commences chaque combat avec un bouclier de ${e.amount}, jusqu'à ton deuxième tour`;
  }
}
/** Ce que dit un gardien à ce moment du combat. */
export function lineOf(e: CombatEvent, s: CombatState, content: Content): { unit: string; text: string } | null {
  const of = (id: string) => content.monsters[s.units.find((u) => u.id === id)?.monsterId ?? ""]?.lines;
  if (e.type === "started") { const unit = s.units.find((u) => of(u.id)); return unit ? { unit: unit.id, text: of(unit.id)!.start } : null; }
  if (e.type === "status" && e.status === "cracked" && of(e.unit)) return { unit: e.unit, text: of(e.unit)!.cracked };
  if (e.type === "knockedOut" && of(e.unit)) return { unit: e.unit, text: of(e.unit)!.ko };
  return null;
}
export const rangeText = (s: Spell) =>
  s.area === "around" ? `jusqu'à ${s.radius} cases autour de soi` : s.maxRange === 0 ? "sur soi" : `portée ${s.minRange === s.maxRange ? s.minRange : `${s.minRange}–${s.maxRange}`}`;

export function describeEvent(e: CombatEvent, s: CombatState, content: Content): string | null {
  const n = (id: string) => s.units.find((u) => u.id === id)?.name ?? id;
  switch (e.type) {
    case "turnStarted": return `Tour ${e.round} : ${n(e.unit)}`;
    case "cast": return `${n(e.unit)} lance ${content.spells[e.spell]!.name}.`;
    case "damaged": {
      const why = e.cause === "burn" ? " (brûlure)" : e.cause === "collision" ? " (choc)" : e.cause === "thorns" ? " (épines)" : "";
      return `${n(e.unit)} perd ${e.amount} PV${why}${e.absorbed ? `, ${e.absorbed} absorbés` : ""}.`;
    }
    case "healed": return `${n(e.unit)} récupère ${e.amount} PV.`;
    case "shielded": return `${n(e.unit)} se protège : bouclier de ${e.amount}.`;
    case "status": return `${n(e.unit)} ${e.status === "burn" ? "est en feu" : e.status === "soak" ? "est trempé" : e.status === "slow" ? "est ralenti" : e.status === "cracked" ? "a sa coquille brisée : tous les coups portent" : "gagne des PM"}.`;
    case "combo": return `Enchaînement réussi : ${content.spells[e.spell]!.name} profite d'une cible ${STATES[content.spells[e.spell]!.combo!.on]} !`;
    case "marked": return `${n(e.unit)} prépare ${content.spells[e.spell]!.name}. Les cases rouges seront frappées à son prochain tour.`;
    case "struck": return `${content.spells[e.spell]!.name} frappe les cases rouges !`;
    case "stone": return "Un rocher sort du sol.";
    case "stoneGone": return "Le rocher s'effondre.";
    case "knockedOut": return `${n(e.unit)} est K.-O. !`;
    case "left": return `${n(e.unit)} quitte le combat.`;
    default: return null;
  }
}
