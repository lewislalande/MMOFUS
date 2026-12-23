import { loadContent } from "@mmo/content";
import { rusher, runCombat, tactician } from "./bots.ts";

const content = loadContent();
const N = Number(process.argv[2] ?? 300);
const builds: [string, string[]][] = [
  ["cendrel", ["tison", "brasier", "ressac", "rempart"]],
  ["ondil", ["ressac", "ronces", "tison", "rempart"]],
];
const rows: Record<string, Record<string, string>> = {};
for (const e of Object.values(content.encounters)) {
  const row: Record<string, string> = {};
  for (const [creature, spells] of builds) for (const heroLevel of [1, 5]) for (const bot of [rusher, tactician]) {
    let wins = 0, hp = 0, stuck = 0;
    for (let seed = 1; seed <= N; seed++) {
      const { state } = runCombat(content, { creature, spells, monsters: e.monsters, arena: e.arena, level: e.level, heroLevel, seed, bot });
      if (state.phase !== "ended") stuck++;
      if (state.winner !== "players") continue;
      wins++;
      const me = state.units.find((u) => u.side === "players")!;
      hp += me.hp / me.maxHp;
    }
    row[`${creature} n${heroLevel} ${bot === rusher ? "fonce" : "prudent"}`] =
      `${Math.round((100 * wins) / N)}% (${wins ? Math.round((100 * hp) / wins) : 0})${stuck ? ` ${stuck} sans fin` : ""}`;
  }
  rows[`${e.name} [${e.difficulty}]`] = row;
}
console.log(`${N} combats par case : victoires (PV restants en %)`);
console.table(rows);
