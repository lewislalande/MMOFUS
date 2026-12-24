import { act, computeDamage, createCharacter, repairCharacter } from "@mmo/game-core";
import type { CombatEvent } from "@mmo/game-core";
import { expect, test } from "vitest";
import { cast, content, duel, end, hero, ok, unit } from "./helpers.ts";

const gifted = (talent: string | null, creature: string, spells?: string[]) => ({ ...hero("p1", creature, spells ?? content.creatures[creature]!.starters), talent });
const lost = (events: CombatEvent[], who: string, cause: string) => events.filter((e) => e.type === "damaged" && e.unit === who && e.cause === cause).length;

test("Braises tenaces : les brûlures durent un tour de plus, sans jamais raccourcir une plus longue", () => {
  const burns = (talent: string | null) => {
    const s = duel({ hero: gifted(talent, "cendrel"), monsters: [{ id: "marmoroc", pos: { x: 7, y: 4 } }] });
    ok(cast(s, "brasier", { x: 7, y: 4 }));
    let n = 0;
    for (let i = 0; i < 12 && s.phase === "active"; i++) n += lost(end(s), "m1", "burn");
    return n;
  };
  expect([burns(null), burns("braises-tenaces")]).toEqual([2, 3]);
  const s = duel({ hero: gifted(null, "cendrel") });
  unit(s, "m1").burnTurns = 3;
  ok(cast(s, "brasier", { x: 7, y: 4 }));
  expect(unit(s, "m1").burnTurns).toBe(3);
});
test("Sang brûlant : +15 % sous la moitié des PV, pas avant", () => {
  const s = duel({ hero: gifted("sang-brulant", "cendrel") }), me = unit(s, "p1"), foe = unit(s, "m1");
  const hit = () => computeDamage(content, me, foe, "roche", 100);
  const base = hit();
  me.hp = me.maxHp / 2;
  expect(hit()).toBe(base);
  me.hp = me.maxHp / 2 - 1;
  expect(hit()).toBe(Math.floor(base * 1.15));
});
test("Eau claire : les soins rendent 20 % de plus", () => {
  const healed = (talent: string | null) => {
    const s = duel({ hero: gifted(talent, "ondil"), seed: 4 });
    unit(s, "p1").hp = 5;
    ok(cast(s, "source-vive", { x: 7, y: 7 }));
    return unit(s, "p1").hp - 5;
  };
  // 8 à 10 PV, plus 20 % pour un sort de son élément.
  const normal = healed(null), more = healed("eau-claire");
  expect(more).toBeGreaterThan(normal);
  expect(more).toBeLessThanOrEqual(Math.floor(10 * 1.2 * 1.2));
});
test("Premier courant : 1 PM de plus au premier tour seulement", () => {
  const s = duel({ hero: gifted("premier-courant", "ondil") });
  expect(unit(s, "p1").mp).toBe(4);
  end(s); end(s);
  expect(unit(s, "p1").mp).toBe(3);
});
test("Épines : 3 dégâts à qui blesse au contact, jamais de loin ni entre alliés", () => {
  const s = duel({ hero: gifted("epines", "frondin"), monsters: [{ id: "marmoroc", pos: { x: 7, y: 6 } }] });
  unit(s, "m1").spells = ["coup-incisives", "lache-pierre"];
  end(s);
  const before = unit(s, "m1").hp;
  const events = ok(cast(s, "coup-incisives", { x: 7, y: 7 }));
  expect(lost(events, "m1", "thorns")).toBe(1);
  expect(unit(s, "m1").hp).toBe(before - 3);
  unit(s, "m1").pos = { x: 7, y: 4 };
  expect(lost(ok(cast(s, "lache-pierre", { x: 7, y: 7 })), "m1", "thorns")).toBe(0);
  // Un monstre achevé par les épines perd son tour, et le combat se termine.
  const t = duel({ hero: gifted("epines", "frondin"), monsters: [{ id: "marmoroc", pos: { x: 7, y: 6 } }] });
  end(t);
  unit(t, "m1").hp = 2;
  ok(cast(t, "coup-incisives", { x: 7, y: 7 }));
  expect(t).toMatchObject({ phase: "ended", winner: "players" });
});
test("Racines profondes : 3 PV au début de chaque tour, sans dépasser le maximum", () => {
  const s = duel({ hero: gifted("racines-profondes", "frondin") }), me = unit(s, "p1");
  expect(me.hp).toBe(me.maxHp);
  me.hp = 20;
  end(s); end(s);
  expect(me.hp).toBe(23);
});
test("Ancrage : ni poussée ni choc", () => {
  const shoved = (talent: string | null) => {
    const s = duel({ hero: gifted(talent, "ammon"), monsters: [{ id: "magmastodonte", pos: { x: 7, y: 6 } }] });
    end(s);
    ok(cast(s, "coup-defenses", { x: 7, y: 7 }));
    return unit(s, "p1").pos.y;
  };
  expect([shoved(null), shoved("ancrage")]).toEqual([8, 7]);
});
test("Carapace : bouclier de 10 dès le début, gardé au premier tour, perdu au deuxième", () => {
  const s = duel({ hero: gifted("carapace", "ammon") });
  expect(unit(s, "p1").shield).toBe(10);
  end(s);
  expect(unit(s, "p1").shield).toBe(10);
  end(s);
  expect(unit(s, "p1").shield).toBe(0);
});
test("un talent inconnu ou d'un autre élément est retiré, et ne change rien en combat", () => {
  for (const talent of ["lune", "epines", undefined]) {
    const c = { ...createCharacter(content, { id: "a", name: "A", creature: "cendrel" }), talent } as ReturnType<typeof createCharacter>;
    repairCharacter(c, content);
    expect(c.talent).toBeNull();
  }
  const s = duel({ hero: gifted("lune", "cendrel") });
  expect(act(s, content, "p1", { type: "endTurn" }).ok).toBe(true);
});
