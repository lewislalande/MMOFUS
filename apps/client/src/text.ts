import { rankBonus } from "@mmo/game-core";
import type { CombatEvent, CombatState, Content, Refusal, Spell, Talent } from "@mmo/game-core";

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

export function describeSpell(spell: Spell, content: Content, rank = 1): string {
  const up = (n: number) => Math.floor(n * rankBonus(content, rank) + 1e-9);
  const parts = spell.effects.map((e) => {
    switch (e.type) {
      case "damage": return `${up(e.min)}–${up(e.max)} dégâts${e.lifesteal ? ", la moitié te soigne" : ""}${e.who === "foes" ? " aux ennemis" : e.who === "others" ? " à tous les autres, alliés compris" : ""}`;
      case "heal": return `rend ${up(e.min)}–${up(e.max)} PV${spell.area === "around" ? " aux alliés et à toi" : ""}`;
      case "shield": return `bouclier de ${up(e.amount)}`;
      case "push": return `repousse de ${e.cells} cases`;
      case "burn": return `brûle (${content.rules.burnDamage} PV pendant ${content.rules.burnTurns} tours)`;
      case "slow": return `retire ${e.mp ?? content.rules.slowMp} PM au prochain tour`;
      case "haste": return `donne ${e.mp} PM, tout de suite pour toi, au prochain tour pour un allié`;
      case "stone": return `pose un rocher sur une case libre pendant ${e.rounds} tours`;
    }
  });
  if (spell.area === "cross") parts.push("zone en croix");
  if (spell.straightLine) parts.push("en ligne droite");
  if (spell.perTurn) parts.push(`${spell.perTurn} fois par tour`);
  if (spell.everyTurns) parts.push(`1 fois tous les ${spell.everyTurns} tours`);
  return parts.join(", ");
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
    case "status": return `${n(e.unit)} ${e.status === "burn" ? "est en feu" : e.status === "slow" ? "est ralenti" : "gagne des PM"}.`;
    case "stone": return "Un rocher sort du sol.";
    case "stoneGone": return "Le rocher s'effondre.";
    case "knockedOut": return `${n(e.unit)} est K.-O. !`;
    case "left": return `${n(e.unit)} quitte le combat.`;
    default: return null;
  }
}
