import { act, activeUnits, chooseMonsterAction, creatureSpells, currentUnit, isWalkable, playMonsters, posKey, terrain } from "@mmo/game-core";
import type { Encounter } from "@mmo/game-core";
import { expect, test } from "vitest";
import { planner, rusher, runCombat, scatter, tactician } from "../../../tools/bots.ts";
import { ALL, content, duel, end, ok, unit } from "./helpers.ts";

test("l'Épineux avance puis frappe au contact", () => {
  const s = duel();
  end(s);
  playMonsters(s, content);
  expect(unit(s, "m1").pos).toEqual({ x: 7, y: 6 });
  expect(unit(s, "p1").hp).toBeLessThan(50);
});
test("le Crapierre tire puis garde ses distances", () => {
  const s = duel({ monsters: [{ id: "crapierre", pos: { x: 7, y: 6 } }] });
  end(s);
  playMonsters(s, content);
  expect(unit(s, "p1").hp).toBeLessThan(50);
  expect(Math.abs(unit(s, "m1").pos.x - 7) + Math.abs(unit(s, "m1").pos.y - 7)).toBeGreaterThanOrEqual(4);
});
test("un monstre coincé derrière ses alliés passe son tour sans erreur", () => {
  const s = duel({ heroPos: { x: 0, y: 0 }, monsters: [
    { id: "epineux", pos: { x: 14, y: 14 } }, { id: "epineux", pos: { x: 13, y: 14 } }, { id: "epineux", pos: { x: 14, y: 13 } },
  ] });
  s.turnIndex = s.order.indexOf("m1");
  expect(chooseMonsterAction(s, content)).toEqual({ type: "endTurn" });
});
test("même graine et mêmes actions : même combat, même après passage en JSON", () => {
  const setup = { creature: "cendrel", spells: ALL.slice(0, 4), monsters: ["epineux", "crapierre"], bot: tactician };
  const a = runCombat(content, { ...setup, seed: 42 });
  expect(runCombat(content, { ...setup, seed: 42 }).log).toEqual(a.log);
  expect(runCombat(content, { ...setup, seed: 43 }).log).not.toEqual(a.log);
  const s = duel();
  const copy = JSON.parse(JSON.stringify(s));
  for (const x of [s, copy]) ok(act(x, content, "p1", { type: "cast", spell: "tison", target: { x: 7, y: 4 } }));
  expect(copy).toEqual(s);
});
test("400 combats variés, de 1 à 8 joueurs, se terminent sans état impossible", { timeout: 60_000 }, () => {
  for (let seed = 1; seed <= 400; seed++) {
    const players = (seed % 8) + 1;
    const monsters = Array.from({ length: ((seed * 3) % 8) + 1 }, (_, i) => ((seed + i) % 2 ? "epineux" : "crapierre"));
    const spells = [0, 1, 2, 3].map((i) => ALL[(seed + i * 2 + (i > 1 ? 1 : 0)) % ALL.length]!);
    const check = (bot: typeof rusher): typeof rusher => (s, c) => {
      const alive = activeUnits(s);
      expect(new Set(alive.map((u) => posKey(u.pos))).size).toBe(alive.length);
      for (const u of s.units) {
        if (u.hp < 0 || u.hp > u.maxHp || u.ap < 0 || u.mp < 0 || !isWalkable(terrain(s), u.pos)) throw new Error(`État impossible, graine ${seed}`);
      }
      expect(currentUnit(s)!.hp).toBeGreaterThan(0);
      return bot(s, c);
    };
    const { state } = runCombat(content, {
      creature: seed % 2 ? "cendrel" : "ondil", spells: [...new Set(spells)], monsters, players, seed, bot: check(seed % 3 ? tactician : rusher),
    });
    if (state.phase !== "ended" && spells.some((x) => content.spells[x]!.effects.some((e) => e.type === "damage") && content.spells[x]!.maxRange > 0) && state.round > 60) throw new Error(`Combat sans fin, graine ${seed}`);
  }
});
/** Niveau où l'on arrive dans chaque lieu en ne faisant que les quêtes. */
const ARRIVAL: Record<string, number> = { house: 1, blight: 2, forest: 3, lake: 5, mountain: 6, cave: 7, volcano: 8, incubator: 10 };
const BASE: Record<string, string> = { cendrel: "tison", ondil: "jet-vif", frondin: "ronces", ammon: "eclat-silex" };
/** Victoires sur 40 d'un joueur seul, sans objet, avec tous ses sorts ou un seul. */
function wins(creature: string, e: Encounter, only?: string) {
  const heroLevel = ARRIVAL[content.arenas[e.arena]!.theme]!;
  const known = creatureSpells(content, creature).filter((s) => s.level <= heroLevel).map((s) => s.id);
  const spells = only ? [only] : [...new Set([...known.slice(0, 3), known.at(-1)!])];
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { state } = runCombat(content, { creature, spells, monsters: e.monsters, arena: e.arena, level: e.level, heroLevel, invest: true, ranks: { [BASE[creature]!]: Math.min(3, 1 + Math.floor((heroLevel - 1) / 2)) }, seed, bot: tactician });
    if (state.winner === "players") n++;
  }
  return n;
}
test("chaque créature gagne seule les combats faciles, de quête et moyens", { timeout: 120_000 }, () => {
  for (const c of Object.values(content.creatures)) for (const e of Object.values(content.encounters)) {
    if (!e.quest && e.difficulty !== "moyenne" && e.difficulty !== "facile") continue;
    // Ce robot ne se soigne pas : un vrai joueur fait mieux.
    expect(wins(c.id, e), `${c.name} contre ${e.name}`).toBeGreaterThanOrEqual(e.quest || e.difficulty === "facile" ? 36 : 24);
  }
});
test("répéter un seul sort ne suffit plus contre les gardiens, combiner ses sorts si", { timeout: 120_000 }, () => {
  const guardians = ["gardien-foret", "voleur-lac", "gardien-mine", "gardien-volcan"].map((id) => content.encounters[id]!);
  const rate = (only: boolean) => Object.keys(content.creatures).flatMap((c) => guardians.map((e) => wins(c, e, only ? BASE[c] : undefined))).reduce((a, b) => a + b, 0) / (16 * 40);
  const [spam, varied] = [rate(true), rate(false)];
  expect(spam).toBeLessThan(0.35);
  expect(varied).toBeGreaterThan(0.55);
  // Toute attaque a une limite par tour ou un temps de recharge.
  for (const c of Object.keys(content.creatures)) for (const s of creatureSpells(content, c).map((x) => content.spells[x.id]!)) if (s.effects.some((x) => x.type === "damage")) expect(s.perTurn ?? s.everyTurns, s.name).toBeDefined();
});

test("enchaîner bat nettement lancer ses sorts au hasard", { timeout: 120_000 }, () => {
  const total = { planner: 0, scatter: 0 };
  for (const c of Object.keys(content.creatures)) for (const id of ["mont-trio", "gardien-mine", "volcan-trio"]) {
    const e = content.encounters[id]!, spells = creatureSpells(content, c).map((x) => x.id).filter((_, i) => i !== 2);
    for (const [name, bot] of [["planner", planner], ["scatter", scatter]] as const) for (let seed = 1; seed <= 6; seed++) {
      const { state } = runCombat(content, { creature: c, spells, monsters: e.monsters, arena: e.arena, level: e.level, heroLevel: 8, invest: true, seed, bot });
      if (state.winner === "players") total[name]++;
    }
  }
  expect(total.planner, JSON.stringify(total)).toBeGreaterThanOrEqual(total.scatter * 1.25);
});

test("le gardien de la forêt est dur seul, mais chaque créature peut le battre ; à deux, il tombe souvent", { timeout: 60_000 }, () => {
  const e = content.encounters["gardien-foret"]!;
  for (const c of Object.values(content.creatures)) for (const [players, atLeast] of [[1, 8], [2, 24]] as const) {
    let wins = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { state } = runCombat(content, { creature: c.id, spells: c.starters, monsters: e.monsters, arena: e.arena, level: e.level, heroLevel: 5, invest: true, players, seed, bot: tactician });
      if (state.winner === "players") wins++;
    }
    expect(wins, `${players} ${c.name}`).toBeGreaterThanOrEqual(atLeast);
  }
});
test("Galetor se replie avant le contact, et la fureur du Ronçours épargne ses alliés", () => {
  const s = duel({ monsters: [{ id: "galetor", pos: { x: 7, y: 4 } }] });
  end(s);
  expect(chooseMonsterAction(s, content)).toMatchObject({ type: "cast", spell: "repli" });
  const t = duel({ monsters: [{ id: "roncours", pos: { x: 7, y: 6 } }, { id: "jeune-epineux", pos: { x: 6, y: 6 } }] });
  t.turnIndex = t.order.indexOf("m1");
  const young = unit(t, "m2").hp;
  ok(act(t, content, "m1", { type: "cast", spell: "fureur-ronces", target: { x: 7, y: 6 } }));
  expect(unit(t, "m2").hp).toBe(young);
  expect(unit(t, "p1").hp).toBeLessThan(50);
  expect(unit(t, "p1").slowed).toBe(1);
});
