import { act, comboTargets, creatureSpells, previewCast } from "@mmo/game-core";
import type { CombatEvent } from "@mmo/game-core";
import { expect, test } from "vitest";
import { cast, content, duel, end, hero, ok, unit } from "./helpers.ts";

const lost = (events: CombatEvent[], cause = "spell") => events.reduce((n, e) => n + (e.type === "damaged" && e.unit === "m1" && e.cause === cause ? e.amount : 0), 0);
const bonus = (events: CombatEvent[]) => events.filter((e) => e.type === "combo").length;
const foe = { x: 7, y: 4 };
/** Une cible qui encaisse, pour comparer des dégâts. */
function tough(creature: string, spells: string[], heroPos = { x: 7, y: 7 }) {
  const s = duel({ hero: hero("p1", creature, spells), heroPos, monsters: [{ id: "epineux", pos: foe }] });
  Object.assign(unit(s, "m1"), { hp: 500, maxHp: 500 });
  return s;
}

test("Kelly : Brasier puis Tison dans le même tour, la cible en feu prend plus", () => {
  const plain = tough("cendrel", ["tison", "brasier"]), chained = tough("cendrel", ["tison", "brasier"]);
  chained.rng = plain.rng;
  expect(comboTargets(chained, content, unit(chained, "p1"), "tison")).toEqual([]);
  ok(cast(chained, "brasier", foe));
  expect(comboTargets(chained, content, unit(chained, "p1"), "tison").map((u) => u.id)).toEqual(["m1"]);
  chained.rng = plain.rng;
  const [a, b] = [ok(cast(plain, "tison", foe)), ok(cast(chained, "tison", foe))];
  expect([bonus(a), bonus(b)]).toEqual([0, 1]);
  expect(lost(b)).toBeGreaterThan(lost(a) * 1.5);
  // 3 + 3 : tout le tour a servi.
  expect(unit(chained, "p1").ap).toBe(0);
});
test("le feu dure assez pour enchaîner au tour suivant, puis s'éteint", () => {
  const s = tough("cendrel", ["brasier", "embrasement"]);
  ok(cast(s, "brasier", foe));
  end(s); end(s);
  expect(comboTargets(s, content, unit(s, "p1"), "embrasement")).toHaveLength(1);
  end(s); end(s);
  expect(comboTargets(s, content, unit(s, "p1"), "embrasement")).toHaveLength(0);
});
test("Ondil : Jet vif trempe, Ressac pousse alors deux fois plus loin", () => {
  const s = tough("ondil", ["jet-vif", "ressac"], { x: 7, y: 7 });
  unit(s, "m1").pos = { x: 7, y: 6 };
  const dry = structuredClone(s);
  ok(cast(dry, "ressac", { x: 7, y: 6 }));
  expect(unit(dry, "m1").pos.y).toBe(4);
  ok(cast(s, "jet-vif", { x: 7, y: 6 }));
  ok(cast(s, "ressac", { x: 7, y: 6 }));
  expect(unit(s, "m1").pos.y).toBe(2);
  expect(unit(s, "p1").ap).toBe(0);
});
test("Grande marée ne frappe plus fort que les ennemis trempés, et soigne comme avant", () => {
  const s = duel({ hero: { ...hero("p1", "ondil", ["jet-vif", "grande-maree"]), hp: 20 }, monsters: [{ id: "crapierre", pos: { x: 7, y: 6 } }, { id: "crapierre", pos: { x: 6, y: 7 } }] });
  for (const id of ["m1", "m2"]) Object.assign(unit(s, id), { hp: 500, maxHp: 500 });
  unit(s, "m1").soakTurns = 1;
  const events = ok(cast(s, "grande-maree", { x: 7, y: 7 }));
  expect(events.filter((e) => e.type === "combo")).toEqual([{ type: "combo", unit: "m1", spell: "grande-maree" }]);
  expect(500 - unit(s, "m1").hp).toBeGreaterThan(1.5 * (500 - unit(s, "m2").hp));
  expect(unit(s, "p1").hp).toBeGreaterThan(20);
});
test("Frondin : Enracinement puis Lien de sève, tous les dégâts soignent", () => {
  const s = tough("frondin", ["enracinement", "lien-seve"], { x: 7, y: 6 });
  unit(s, "p1").hp = 10;
  ok(cast(s, "enracinement", foe));
  const events = ok(cast(s, "lien-seve", foe));
  expect(unit(s, "p1").hp).toBe(10 + lost(events));
  expect(unit(s, "p1").ap).toBe(0);
});
test("Ronces laisse la cible ralentie jusqu'au tour suivant de Frondin", () => {
  const s = tough("frondin", ["ronces", "lien-seve"], { x: 7, y: 6 });
  ok(cast(s, "ronces", foe));
  end(s); end(s);
  expect(comboTargets(s, content, unit(s, "p1"), "lien-seve")).toHaveLength(1);
});
test("Ammon : le rocher se pose par-dessus la cible, puis Coup d'épaule l'écrase dessus", () => {
  const s = tough("ammon", ["pierre-levee", "coup-epaule"], { x: 7, y: 5 });
  expect(comboTargets(s, content, unit(s, "p1"), "coup-epaule")).toHaveLength(0);
  ok(cast(s, "pierre-levee", { x: 7, y: 3 }));
  expect(comboTargets(s, content, unit(s, "p1"), "coup-epaule")).toHaveLength(1);
  const events = ok(cast(s, "coup-epaule", foe));
  expect(bonus(events)).toBe(1);
  expect(lost(events, "collision")).toBe(10);
  expect(unit(s, "p1").ap).toBe(0);
});
test("un sort ne profite pas de l'état qu'il pose lui-même, et un allié peut en profiter", () => {
  const s = tough("frondin", ["floraison"], { x: 7, y: 7 });
  expect(bonus(ok(cast(s, "floraison", foe)))).toBe(0);
  const t = tough("cendrel", ["tison"]);
  unit(t, "m1").burnTurns = 1;
  expect(bonus(ok(cast(t, "tison", foe)))).toBe(1);
});
test("l'aperçu compte le bonus et le signale", () => {
  const s = tough("cendrel", ["tison", "brasier"]);
  const before = previewCast(s, content, "p1", "tison", foe)![0]!;
  ok(cast(s, "brasier", foe));
  const after = previewCast(s, content, "p1", "tison", foe)![0]!;
  expect([before.combo, after.combo]).toEqual([false, true]);
  expect(after.damageMin).toBeGreaterThan(before.damageMax);
  const events = ok(act(s, content, "p1", { type: "cast", spell: "tison", target: foe }));
  expect(lost(events)).toBeGreaterThanOrEqual(after.damageMin);
  expect(lost(events)).toBeLessThanOrEqual(after.damageMax);
});
test("chaque créature a un tour plein qui prépare puis enchaîne, dès le niveau 2", () => {
  const sets: Record<string, string> = { burn: "burning", soak: "soaked", slow: "slowed", stone: "cornered" };
  for (const c of Object.keys(content.creatures)) {
    const own = creatureSpells(content, c).filter((x) => x.level <= 2).map((x) => content.spells[x.id]!);
    const pairs = own.flatMap((a) => own.filter((b) => b.combo && a.ap + b.ap === content.rules.ap && a.effects.some((e) => sets[e.type] === b.combo!.on)));
    expect(pairs.length, content.creatures[c]!.name).toBeGreaterThan(0);
    // Aucun sort ne condamne à perdre des PA : chacun entre dans un tour de 6 PA.
    const all = creatureSpells(content, c).map((x) => content.spells[x.id]!);
    const twice = all.flatMap((x) => (x.perTurn && x.perTurn > 1 ? [x, x] : [x]));
    const full = (left: number, from: number): boolean => left === 0 || twice.some((x, i) => i >= from && x.ap <= left && full(left - x.ap, i + 1));
    for (const x of all) expect(twice.filter((y) => y !== x).some((y) => y.ap === content.rules.ap - x.ap) || full(content.rules.ap - x.ap, 0), x.name).toBe(true);
  }
});
