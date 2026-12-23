import { loadContent, loadWorld } from "@mmo/content";
import { createRoamer, inSafeZone, isFree, roam, walk, WALK_SPEED } from "@mmo/game-core";
import { expect, test } from "vitest";
import raw from "../../content/data/world.json" with { type: "json" };

const content = loadContent();
const world = loadWorld(content);

test("on n'avance pas plus vite en diagonale, ni en trichant sur la direction", () => {
  const from = world.spawn;
  const speed = (x: number, y: number) => { const p = walk(world, from, { x, y }, WALK_SPEED); return Math.hypot(p.x - from.x, p.y - from.y); };
  expect(speed(0, 1)).toBeCloseTo(0.25);
  expect(speed(1, 1)).toBeCloseTo(0.25);
  expect(speed(900, 0)).toBeCloseTo(0.25);
  expect(speed(NaN, 1)).toBe(0);
});
test("personne ne traverse les obstacles, même en marchant au hasard longtemps", () => {
  let p = { ...world.spawn }, dir = { x: 0, y: 1 }, seed = 5;
  for (let i = 0; i < 40000; i++) {
    seed = (seed * 48271) % 2147483647;
    if (seed % 9 === 0) dir = { x: (seed % 200) / 100 - 1, y: ((seed >> 8) % 200) / 100 - 1 };
    p = walk(world, p, dir, WALK_SPEED);
    if (!isFree(world, p)) throw new Error(`Bloqué dans un mur en ${p.x}, ${p.y}`);
  }
});
test("les monstres restent près de chez eux et hors du village", () => {
  const dice = { rng: 3 };
  for (const spawn of world.groups) {
    const r = createRoamer(spawn);
    let far = 0;
    for (let i = 0; i < 20000; i++) {
      roam(world, r, dice);
      far = Math.max(far, Math.hypot(r.x - spawn.x, r.y - spawn.y));
      if (inSafeZone(world, r)) throw new Error(`${spawn.id} est entré au village`);
    }
    expect(far).toBeGreaterThan(0.5);
    expect(far).toBeLessThan(spawn.radius + 0.5);
  }
});
test("une carte invalide est refusée", () => {
  const broken = (change: (w: any) => void) => () => { const w = structuredClone(raw); change(w); loadWorld(content, w); };
  expect(broken((w) => { w.spawn = { x: 0.5, y: 0.5 }; })).toThrow(/arrivée/);
  expect(broken((w) => { w.groups[0].encounter = "dragon"; })).toThrow(/dragon/);
  expect(broken((w) => { w.rows[3] = "x"; })).toThrow(/longueurs/);
  expect(broken((w) => { w.rows = w.rows.map((r: string) => r.slice(0, 26) + "x" + r.slice(27)); w.rows[31] = "x".repeat(60); })).toThrow(/inaccessible/);
});
