import { act, activeUnits, chooseMonsterAction, currentUnit, isWalkable, playMonsters, posKey, terrain } from "@mmo/game-core";
import { expect, test } from "vitest";
import { rusher, runCombat, tactician } from "../../../tools/bots.ts";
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
test("chaque créature gagne seule les combats de quête et moyens avec ses sorts de départ", { timeout: 60_000 }, () => {
  for (const c of Object.values(content.creatures)) for (const e of Object.values(content.encounters)) {
    if (!e.quest && e.difficulty !== "moyenne") continue;
    // On arrive en forêt vers le niveau 3, au lac au niveau 5 au moins, en montagne au niveau 6, au volcan au niveau 8 : un de moins ici pour ces trois zones, par prudence.
    const heroLevel = { forest: 3, lake: 4, mountain: 5, volcano: 7 }[content.arenas[e.arena]!.theme as string];
    let wins = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { state } = runCombat(content, { creature: c.id, spells: c.starters, monsters: e.monsters, arena: e.arena, level: e.level, ...(heroLevel ? { heroLevel, invest: true } : {}), seed, bot: tactician });
      if (state.winner === "players") wins++;
      expect(state.units.find((u) => u.side === "players")!.creature).toBe(c.id);
    }
    // Ce robot ne se soigne pas : un vrai joueur fait mieux, surtout avec Ondil.
    expect(wins, `${c.name} contre ${e.name}`).toBeGreaterThanOrEqual(e.quest ? 36 : 30);
  }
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
