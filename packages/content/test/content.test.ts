import { loadContent, rawContent } from "@mmo/content";
import { expect, test } from "vitest";

const broken = (change: (raw: any) => void) => {
  const raw = structuredClone(rawContent);
  change(raw);
  return () => loadContent(raw);
};

test("le contenu livré est valide", () => {
  const c = loadContent();
  expect(Object.keys(c.spells)).toHaveLength(33);
  expect(c.rules).toMatchObject({ ap: 6, mp: 3, maxPlayers: 8 });
});
test("chaque élément a une force et une faiblesse", () => {
  const all = Object.values(loadContent().elements);
  for (const e of all) {
    expect(e.beats).toHaveLength(1);
    expect(all.filter((o) => o.beats.includes(e.id))).toHaveLength(1);
  }
});
test("une erreur de contenu est signalée au chargement", () => {
  expect(broken((r) => { r.monsters[0].spells = ["inconnu"]; })).toThrow(/Épineux.*inconnu/);
  expect(broken((r) => { r.spells[0].degats = 3; })).toThrow();
  expect(broken((r) => { r.spells.push(r.spells[0]); })).toThrow(/double/);
  expect(broken((r) => { r.arenas[0].rows[0] = "..."; })).toThrow(/longueurs/);
  expect(broken((r) => { r.rules.maxPlayers = 9; })).toThrow(/départs de joueurs/);
});
