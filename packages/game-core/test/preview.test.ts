import { previewCast } from "@mmo/game-core";
import { expect, test } from "vitest";
import { cast, content, duel, ok, unit } from "./helpers.ts";

test("l'aperçu ne change pas le combat et encadre le vrai résultat, collision comprise", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = duel({ seed, heroPos: { x: 7, y: 3 }, monsters: [{ id: "epineux", pos: { x: 7, y: 1 } }] });
    const before = structuredClone(s);
    const [p] = previewCast(s, content, "p1", "ressac", { x: 7, y: 1 })!;
    expect(s).toEqual(before);
    ok(cast(s, "ressac", { x: 7, y: 1 }));
    const lost = unit(s, "m1").maxHp - unit(s, "m1").hp;
    expect(lost).toBeGreaterThanOrEqual(p!.damageMin);
    expect(lost).toBeLessThanOrEqual(p!.damageMax);
  }
});
test("l'aperçu annonce un K.-O. certain ou possible, et rien pour un sort impossible", () => {
  const s = duel();
  unit(s, "m1").hp = 14;
  expect(previewCast(s, content, "p1", "tison", { x: 7, y: 4 })![0]!.knockout).toBe("maybe");
  unit(s, "m1").hp = 5;
  expect(previewCast(s, content, "p1", "tison", { x: 7, y: 4 })![0]!.knockout).toBe("yes");
  expect(previewCast(s, content, "p1", "tison", { x: 0, y: 0 })).toBeNull();
});
