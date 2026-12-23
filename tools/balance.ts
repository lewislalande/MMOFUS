import { loadContent } from "@mmo/content";
import { rusher, runCombat, tactician } from "./bots.ts";

const content = loadContent();
const N = 500;
const builds: [string, string[]][] = [
  ["cendrel", ["tison", "brasier", "ressac", "rempart"]],
  ["ondil", ["ressac", "ronces", "tison", "rempart"]],
];
const groups = [["epineux"], ["crapierre"], ["epineux", "crapierre"], ["epineux", "epineux", "crapierre"]];
const crowds: [number, string[]][] = [[4, ["epineux", "epineux", "crapierre", "crapierre"]], [8, Array.from({ length: 8 }, (_, i) => (i % 2 ? "epineux" : "crapierre"))]];

const run = (creature: string, spells: string[], monsters: string[], players: number) => {
  const cell = (bot: typeof rusher) => {
    let wins = 0, hp = 0, rounds = 0, stuck = 0;
    for (let seed = 1; seed <= N; seed++) {
      const { state } = runCombat(content, { creature, spells, monsters, players, seed, bot });
      if (state.phase !== "ended") stuck++;
      rounds += state.round;
      if (state.winner !== "players") continue;
      wins++;
      const mine = state.units.filter((u) => u.side === "players");
      hp += mine.reduce((t, u) => t + u.hp / u.maxHp, 0) / mine.length;
    }
    return `${Math.round((100 * wins) / N)} % (${wins ? Math.round((100 * hp) / wins) : 0} % PV, ${(rounds / N).toFixed(1)} tours${stuck ? `, ${stuck} sans fin` : ""})`;
  };
  console.log(`${creature} x${players} contre ${monsters.join("+")}\n   fonceur ${cell(rusher)} | tacticien ${cell(tactician)}`);
};
console.log(`${N} combats par ligne : victoires (PV restants en cas de victoire, durée)`);
for (const [c, sp] of builds) {
  for (const g of groups) run(c, sp, g, 1);
  for (const [n, g] of crowds) run(c, sp, g, n);
}
