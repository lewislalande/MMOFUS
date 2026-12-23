import { cleanCommand, currentUnit, Fight } from "@mmo/game-core";
import { expect, test } from "vitest";
import { content, hero, ok, unit } from "./helpers.ts";

const start = (ids = ["p1"], encounter = "duo", seed = 4) => {
  const f = new Fight(content, encounter, seed, 0);
  for (const id of ids) ok(f.join(hero(id)));
  return f;
};

test("la préparation démarre seule après 30 secondes", () => {
  const f = start();
  expect(f.update(29_999)).toBeNull();
  expect(f.update(30_000)).not.toBeNull();
  expect(f.state.phase).toBe("active");
});
test("le tour d'un joueur passe après 30 secondes, plus la durée des animations", () => {
  const f = start();
  ok(f.command("p1", { type: "ready" }, 0));
  expect(currentUnit(f.state)!.id).toBe("p1");
  expect(f.deadline).toBeGreaterThanOrEqual(30_000);
  expect(f.update(f.deadline - 1)).toBeNull();
  const round = f.state.round;
  expect(f.update(f.deadline)).not.toBeNull();
  expect(f.state.phase === "ended" || f.state.round > round).toBe(true);
});
test("le tour d'un absent passe au bout de 5 secondes environ", () => {
  const f = start(["p1", "p2"]);
  for (const id of ["p1", "p2"]) ok(f.command(id, { type: "ready" }, 0));
  const who = currentUnit(f.state)!.id;
  expect(f.update(f.deadline - 25_001, () => false)).toBeNull();
  expect(f.update(f.deadline - 24_999, () => false)).not.toBeNull();
  expect(currentUnit(f.state)!.id).not.toBe(who);
});
test("un joueur laissé seul par ses alliés continue, et la fuite de tous termine le combat", () => {
  const f = start(["p1", "p2"]);
  for (const id of ["p1", "p2"]) ok(f.command(id, { type: "ready" }, 0));
  ok(f.command("p1", { type: "leave" }, 10));
  expect(f.state.phase).toBe("active");
  expect(unit(f.state, "p1").left).toBe(true);
  ok(f.command("p2", { type: "leave" }, 20));
  expect(f.state).toMatchObject({ phase: "ended", winner: "monsters" });
  expect(f.update(1e9)).toBeNull();
});
test("les commandes mal formées venues du réseau sont rejetées", () => {
  for (const bad of [null, 3, "ready", {}, { type: "act" }, { type: "act", action: { type: "win" } }, { type: "place", pos: { x: "1", y: 2 } },
    { type: "act", action: { type: "cast", spell: 1, target: { x: 1, y: 1 } } }, { type: "act", action: { type: "move", to: { x: 1.5, y: 1 } } }]) {
    expect(cleanCommand(bad)).toBeNull();
  }
  expect(cleanCommand({ type: "act", action: { type: "move", to: { x: 1, y: 2, z: 9 } }, extra: 1 })).toEqual({ type: "act", action: { type: "move", to: { x: 1, y: 2 } } });
});
