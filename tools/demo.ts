import { loadContent } from "@mmo/content";
import type { CombatEvent } from "@mmo/game-core";
import { runCombat, tactician } from "./bots.ts";

const content = loadContent();
const seed = Number(process.argv[2] ?? 7);
if (!Number.isInteger(seed)) throw new Error("La graine doit être un nombre entier");
const { state, log } = runCombat(content, {
  creature: "cendrel", spells: content.creatures.cendrel!.starters, monsters: ["epineux", "crapierre"], seed, bot: tactician,
});
const name = (id: string) => { const u = state.units.find((x) => x.id === id)!; return u.side === "players" ? "Kelly" : u.name; };
const text = (e: CombatEvent): string => {
  switch (e.type) {
    case "joined": return `${name(e.unit)} entre dans le combat`;
    case "started": return `Ordre : ${e.order.map(name).join(", ")}`;
    case "turnStarted": return `\n[Tour ${e.round}] ${name(e.unit)}`;
    case "moved": return `  avance de ${e.path.length} case(s) vers ${e.path.at(-1)!.x},${e.path.at(-1)!.y}`;
    case "cast": return `  lance ${content.spells[e.spell]!.name}`;
    case "damaged": return `  ${name(e.unit)} perd ${e.amount} PV${e.absorbed ? ` (${e.absorbed} absorbés)` : ""}${e.cause === "burn" ? " (brûlure)" : e.cause === "collision" ? " (collision)" : ""}`;
    case "healed": return `  ${name(e.unit)} récupère ${e.amount} PV`;
    case "shielded": return `  ${name(e.unit)} a un bouclier de ${e.amount}`;
    case "pushed": return `  ${name(e.unit)} est poussé`;
    case "status": return `  ${name(e.unit)} : ${{ burn: "Brûlure", soak: "Trempé", slow: "Ralenti", haste: "PM gagnés", cracked: "Coquille brisée" }[e.status]}`;
    case "combo": return `  enchaînement sur ${name(e.unit)}`;
    case "marked": return `  annonce ${content.spells[e.spell]!.name}`;
    case "struck": return `  ${content.spells[e.spell]!.name} frappe`;
    case "stone": return "  un rocher sort du sol";
    case "stoneGone": return "  le rocher s'effondre";
    case "knockedOut": return `  ${name(e.unit)} est K.-O.`;
    case "left": return `  ${name(e.unit)} quitte le combat`;
    case "ended": return `\n${e.winner === "players" ? "VICTOIRE" : "DÉFAITE"}`;
  }
};
console.log(log.map(text).join("\n"));
