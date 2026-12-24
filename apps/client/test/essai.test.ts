import { expect, test } from "vitest";
import { alive, FIGHTS, HEROES, playFoes, playHeroes, runner, simulate, smart, start } from "../src/essai/rules.ts";

const heroes = Object.keys(HEROES);
const wins = (fight: string, bot: typeof smart) => heroes.flatMap((h) => Array.from({ length: 12 }, (_, i) => simulate(fight, [h], i * 91 + 1, bot))).filter((f) => f.over === "won").length;

test("bien jouer gagne chaque combat, tirer et reculer n'en gagne aucun", { timeout: 60_000 }, () => {
  for (const f of FIGHTS) {
    expect(wins(f.id, smart), f.name).toBeGreaterThanOrEqual(36);
    expect(wins(f.id, runner), f.name).toBeLessThanOrEqual(3);
  }
});
test("tous les combats finissent, sans deux créatures sur la même case", () => {
  for (const f of FIGHTS) for (let seed = 1; seed <= 10; seed++) {
    const g = simulate(f.id, ["cendrel", "ondil"], seed, smart);
    expect(g.over).not.toBeNull();
    const cells = alive(g).map((u) => `${u.pos.x},${u.pos.y}`);
    expect(new Set(cells).size).toBe(cells.length);
  }
});
test("deux joueurs visent la même case : le second s'arrête juste avant", () => {
  const f = start("facile", ["cendrel", "ammon"], 1), to = { x: 4, y: 6 };
  playHeroes(f, [{ id: "h1", action: { type: "move", to } }, { id: "h0", action: { type: "move", to } }]);
  expect(f.units[1]!.pos).toEqual(to);
  expect(f.units[0]!.pos).toEqual({ x: 3, y: 6 });
});
test("le gardien qui charge dans un rocher est assommé", () => {
  const f = start("gardien", ["ammon"], 1), boss = f.units[1]!;
  f.units[2]!.hp = 0;
  boss.pos = { x: 7, y: 5 }; f.units[0]!.pos = { x: 0, y: 0 };
  boss.plan = { kind: "charge", dmg: 17, cells: [{ x: 7, y: 6 }] };
  playFoes(f);
  expect(boss.stun).toBe(2);
});
