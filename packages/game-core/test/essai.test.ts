import type { Step } from "../src/essai.ts";
import { actNow, alive, AP, canAct, cleanSteps, current, FIGHTS, fork, HEROES, passTurn, playFoes, playHeroes, runner, simulate, smart, start } from "@mmo/game-core/essai";
import type { Bot } from "@mmo/game-core/essai";
import { expect, test } from "vitest";

const heroes = Object.keys(HEROES);
const wins = (fight: string, bot: Bot) => heroes.flatMap((h) => Array.from({ length: 6 }, (_, i) => simulate(fight, [h], i * 91 + 1, bot))).filter((f) => f.over === "won").length;
const at = (x: number, y: number) => ({ x, y });

test("bien jouer gagne ; tirer et reculer ne bat ni la bande, ni le gardien", { timeout: 60_000 }, () => {
  for (const f of FIGHTS) expect(wins(f.id, smart), f.name).toBeGreaterThanOrEqual(21);
  for (const id of ["groupe", "gardien"]) expect(wins(id, runner), id).toBeLessThanOrEqual(2);
});
test("à quatre, les combats finissent, sans deux créatures sur la même case", { timeout: 60_000 }, () => {
  for (const f of FIGHTS) for (let seed = 1; seed <= 3; seed++) {
    const g = simulate(f.id, heroes, seed, smart);
    expect(g.over).not.toBeNull();
    expect(new Set(alive(g).map((u) => `${u.pos.x},${u.pos.y}`)).size).toBe(alive(g).length);
  }
});
test("chacun son tour : mêmes équilibres, et chacun joue une fois par tour de table", { timeout: 60_000 }, () => {
  for (const x of FIGHTS) for (const h of heroes) for (let seed = 1; seed <= 3; seed++) expect(simulate(x.id, [h], seed, smart, "turns").over, `${x.name} ${h}`).toBe("won");
  expect(simulate("gardien", ["cendrel"], 1, runner, "turns").over).toBe("lost");
  const f = start("groupe", ["cendrel", "ammon"], 1);
  expect(f.order).toEqual(["h0", "m0", "h1", "m1", "m2"]);
  expect(actNow(f, "h1", { type: "move", to: at(5, 5) })).toBeNull();
  passTurn(f);
  expect(current(f).id).toBe("h1");
  passTurn(f);
  expect([current(f).id, f.round]).toEqual(["h0", 2]);
});
test("6 PA : 1 par case, 2 après une attaque, et rien de plus que le budget", () => {
  const f = start("facile", ["cendrel"], 1), u = f.units[0]!, foe = f.units[1]!;
  foe.hp = foe.max = 500; foe.pos = at(4, 3); f.units[2]!.pos = at(0, 0);
  const hit = { type: "skill", skill: "tison", target: foe.pos, who: foe.id } as const;
  // 2 pas puis une attaque : il reste 1 PA, trop peu pour reculer.
  const a = fork(f);
  playHeroes(a, [{ id: "h0", steps: [{ type: "move", to: at(3, 5) }, hit, { type: "move", to: at(3, 6) }] }]);
  expect(a.units[0]).toMatchObject({ pos: at(3, 5), ap: 1, struck: true });
  // Sans bouger : deux attaques, pas trois.
  const b = fork(f);
  const shots = playHeroes(b, [{ id: "h0", steps: [hit, hit, hit] }]).filter((e) => e.t === "cast");
  expect(shots).toHaveLength(2);
  // Une case de recul après une attaque : 3 + 2.
  playHeroes(f, [{ id: "h0", steps: [hit, { type: "move", to: at(4, 7) }] }]);
  expect(u).toMatchObject({ pos: at(4, 7), ap: 1 });
  playFoes(f);
  expect(u.ap).toBe(AP);
});
test("deux joueurs visent la même case : le second s'arrête juste avant", () => {
  const f = start("facile", ["cendrel", "ammon"], 1), to = at(4, 6);
  playHeroes(f, [{ id: "h1", steps: [{ type: "move", to }] }, { id: "h0", steps: [{ type: "move", to }] }]);
  expect(f.units[1]!.pos).toEqual(to);
  expect(f.units[0]!.pos).toEqual(at(3, 6));
});
test("le gardien qui charge dans un rocher est assommé", () => {
  const f = start("gardien", ["ammon"], 1), boss = f.units[1]!;
  f.units[2]!.hp = 0;
  boss.pos = at(7, 5); f.units[0]!.pos = at(0, 0);
  boss.plan = { kind: "charge", dmg: 17, cells: [at(7, 6)] };
  playFoes(f);
  expect(boss.stun).toBe(2);
});
test("un tour reçu n'importe comment est nettoyé", () => {
  for (const bad of [null, "x", { length: 9 }, [null, 3, { type: "move" }, { type: "move", to: at(99, 0) }, { type: "skill", skill: 4, target: at(1, 1) }]]) expect(cleanSteps(bad)).toEqual([]);
  expect(cleanSteps(Array(50).fill({ type: "berry", extra: 1 }))).toHaveLength(8);
});
test("chacun son tour : deux sorts à 3 PA dans le même tour, pas trois", () => {
  const f = start("facile", ["cendrel"], 1), foe = f.units.find((u) => u.side === "foes")!;
  foe.pos = at(f.units[0]!.pos.x, f.units[0]!.pos.y - 2);
  const hit: Step = { type: "skill", skill: "tison", target: { ...foe.pos }, who: foe.id };
  for (const left of [3, 0]) {
    expect(canAct(f, "h0", hit)).toBe(true);
    expect(actNow(f, "h0", hit)).not.toBeNull();
    expect(f.units[0]!.ap).toBe(left);
  }
  expect(canAct(f, "h0", hit)).toBe(false);
});
