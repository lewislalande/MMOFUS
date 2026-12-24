import {
  act, activeUnits, choosePlacement, computeDamage, createCombat, currentUnit, joinCombat, leaveCombat, setReady, terrain,
} from "@mmo/game-core";
import { describe, expect, test } from "vitest";
import { cast, content, duel, end, hero, ok, unit } from "./helpers.ts";

const prep = (seed = 1) => createCombat(content, { arena: "clairiere", monsters: ["epineux"], seed });

describe("préparation", () => {
  test("8 joueurs au maximum, plus personne après le début", () => {
    const s = prep();
    for (let i = 1; i <= 8; i++) ok(joinCombat(s, content, hero(`p${i}`)));
    expect(joinCombat(s, content, hero("p9"))).toEqual({ ok: false, reason: "combat-full" });
    for (let i = 1; i <= 7; i++) ok(setReady(s, content, `p${i}`, true));
    expect(s.phase).toBe("preparation");
    ok(setReady(s, content, "p8", true));
    expect(s.phase).toBe("active");
    ok(leaveCombat(s, content, "p8"));
    expect(joinCombat(s, content, hero("p9"))).toEqual({ ok: false, reason: "wrong-phase" });
  });
  test("placement sur une case réservée et libre seulement", () => {
    const s = prep();
    ok(joinCombat(s, content, hero("p1")));
    ok(joinCombat(s, content, hero("p2")));
    expect(choosePlacement(s, "p1", { x: 0, y: 0 }).ok).toBe(false);
    expect(choosePlacement(s, "p1", unit(s, "p2").pos).ok).toBe(false);
    ok(choosePlacement(s, "p1", { x: 10, y: 12 }));
    expect(unit(s, "p1").pos).toEqual({ x: 10, y: 12 });
  });
  test("refuse un personnage sans PV, déjà présent, ou avec de mauvais sorts", () => {
    const s = prep();
    expect(joinCombat(s, content, { ...hero(), hp: 0 }).ok).toBe(false);
    expect(joinCombat(s, content, { ...hero(), spells: ["tison", "tison"] }).ok).toBe(false);
    expect(joinCombat(s, content, { ...hero(), spells: ["constructor"] }).ok).toBe(false);
    ok(joinCombat(s, content, { ...hero(), hp: 12 }));
    expect(unit(s, "p1").hp).toBe(12);
    expect(joinCombat(s, content, hero()).ok).toBe(false);
  });
  test("si tous les joueurs partent, le combat se termine", () => {
    const s = prep();
    ok(joinCombat(s, content, hero()));
    ok(leaveCombat(s, content, "p1"));
    expect(s).toMatchObject({ phase: "ended", winner: "monsters" });
  });
});

describe("tours", () => {
  test("6 PA et 3 PM, rendus au tour suivant", () => {
    const s = duel();
    ok(act(s, content, "p1", { type: "move", to: { x: 9, y: 7 } }));
    expect(unit(s, "p1").mp).toBe(1);
    expect(act(s, content, "p1", { type: "move", to: { x: 9, y: 9 } })).toEqual({ ok: false, reason: "not-enough-mp" });
    end(s); end(s);
    expect(unit(s, "p1")).toMatchObject({ ap: 6, mp: 3 });
    expect(s.round).toBe(2);
  });
  test("on ne joue pas à la place d'un autre", () => {
    expect(act(duel(), content, "m1", { type: "endTurn" })).toEqual({ ok: false, reason: "not-your-turn" });
  });
  test("partir pendant son tour passe la main, les alliés continuent", () => {
    const s = prep();
    ok(joinCombat(s, content, hero("p1")));
    ok(joinCombat(s, content, hero("p2")));
    ok(setReady(s, content, "p1", true)); ok(setReady(s, content, "p2", true));
    const first = currentUnit(s)!.id;
    ok(leaveCombat(s, content, first));
    expect(s.phase).toBe("active");
    expect(currentUnit(s)!.id).not.toBe(first);
  });
  test("mourir de brûlure au début de son tour termine le combat", () => {
    const s = duel();
    Object.assign(unit(s, "m1"), { hp: 3, burnTurns: 2 });
    end(s);
    expect(s).toMatchObject({ phase: "ended", winner: "players" });
  });
  test("un combattant qui meurt de brûlure laisse la main au suivant", () => {
    const s = duel({ monsters: [{ id: "epineux", pos: { x: 0, y: 0 } }, { id: "crapierre", pos: { x: 9, y: 0 } }] });
    Object.assign(unit(s, "m1"), { hp: 3, burnTurns: 2 });
    end(s);
    expect(currentUnit(s)!.id).toBe("m2");
  });
});

describe("sorts", () => {
  test("exemple du document : 9 de Feu sur Plante inflige 14", () => {
    const s = duel();
    expect(computeDamage(content, unit(s, "p1"), unit(s, "m1"), "feu", 9)).toBe(14);
  });
  test("affinités, résistance plafonnée et minimum de 1", () => {
    const s = duel();
    const [p, m] = [unit(s, "p1"), unit(s, "m1")];
    p.power = 0;
    m.element = "feu";
    expect(computeDamage(content, p, m, "eau", 10)).toBe(10);
    expect(computeDamage(content, p, m, "plante", 10)).toBe(8);
    expect(computeDamage(content, p, m, "roche", 10)).toBe(12);
    m.resistances = { eau: 90 };
    expect(computeDamage(content, p, m, "eau", 10)).toBe(5);
    expect(computeDamage(content, p, m, "eau", 1)).toBe(1);
  });
  test("un sort refusé ne change rien", () => {
    const s = duel();
    const before = structuredClone(s);
    expect(cast(s, "tison", { x: 7, y: 1 })).toEqual({ ok: false, reason: "out-of-range" });
    expect(cast(s, "tison", { x: 8, y: 7 })).toEqual({ ok: false, reason: "no-target" });
    expect(cast(s, "ronces", { x: 7, y: 4 })).toEqual({ ok: false, reason: "unknown-spell" });
    expect(cast(s, "tison", { x: 7.5, y: 4 }).ok).toBe(false);
    expect(s).toEqual(before);
  });
  test("poussée de 2 cases, puis 5 dégâts par case bloquée", () => {
    const s = duel({ monsters: [{ id: "epineux", pos: { x: 7, y: 4 } }] });
    ok(cast(s, "ressac", { x: 7, y: 4 }));
    expect(unit(s, "m1").pos).toEqual({ x: 7, y: 2 });
    const t = duel({ heroPos: { x: 7, y: 3 }, monsters: [{ id: "epineux", pos: { x: 7, y: 1 } }] });
    const events = ok(cast(t, "ressac", { x: 7, y: 1 }));
    expect(unit(t, "m1").pos).toEqual({ x: 7, y: 0 });
    expect(events).toContainEqual({ type: "damaged", unit: "m1", amount: 5, absorbed: 0, cause: "collision" });
  });
  test("Ressac demande une ligne droite", () => {
    const s = duel({ monsters: [{ id: "epineux", pos: { x: 8, y: 6 } }] });
    expect(cast(s, "ressac", { x: 8, y: 6 })).toEqual({ ok: false, reason: "not-in-line" });
  });
  test("Brasier touche en croix et revient 2 tours plus tard", () => {
    const s = duel({ monsters: [{ id: "crapierre", pos: { x: 7, y: 4 } }, { id: "crapierre", pos: { x: 8, y: 4 } }], heroPos: { x: 7, y: 6 } });
    ok(cast(s, "brasier", { x: 7, y: 4 }));
    expect(unit(s, "m1").hp).toBeLessThan(unit(s, "m1").maxHp);
    expect(unit(s, "m2").burnTurns).toBe(2);
    const wait = () => { end(s); end(s); end(s); };
    wait();
    expect(cast(s, "brasier", { x: 7, y: 4 })).toEqual({ ok: false, reason: "cooldown" });
    wait();
    ok(cast(s, "brasier", { x: 7, y: 4 }));
  });
  test("si tous tombent ensemble, les joueurs perdent", () => {
    const s = duel({ heroPos: { x: 7, y: 6 }, monsters: [{ id: "epineux", pos: { x: 7, y: 5 } }] });
    unit(s, "p1").hp = 1; unit(s, "m1").hp = 1;
    // Portée ramenée à 1 : la croix touche alors le lanceur.
    const close = structuredClone(content);
    close.spells.brasier!.minRange = 1;
    ok(act(s, close, "p1", { type: "cast", spell: "brasier", target: { x: 7, y: 5 } }));
    expect(s).toMatchObject({ phase: "ended", winner: "monsters" });
  });
  test("bouclier : absorbe, puis expire au tour suivant du lanceur", () => {
    const s = duel({ monsters: [{ id: "epineux", pos: { x: 7, y: 6 } }] });
    ok(cast(s, "rempart", { x: 7, y: 7 }));
    expect(cast(s, "rempart", { x: 7, y: 7 })).toEqual({ ok: false, reason: "cast-limit" });
    end(s);
    ok(cast(s, "griffe-ronce", { x: 7, y: 7 }));
    expect(unit(s, "p1").hp).toBe(50);
    expect(unit(s, "p1").shield).toBeGreaterThan(0);
    end(s);
    expect(unit(s, "p1").shield).toBe(0);
  });
  test("Ralenti retire 1 PM une seule fois, sans cumul", () => {
    const s = duel({ hero: hero("p1", "ondil", ["ronces"]) });
    // Deux alliés qui ralentissent la même cible ne la ralentissent qu'une fois.
    ok(cast(s, "ronces", { x: 7, y: 4 }));
    unit(s, "p1").casts = {};
    ok(cast(s, "ronces", { x: 7, y: 4 }));
    end(s);
    expect(unit(s, "m1").mp).toBe(3);
    end(s); end(s);
    expect(unit(s, "m1").mp).toBe(4);
  });
  test("soin limité aux PV maximum, Lien de sève soigne de moitié", () => {
    const s = duel({ hero: { ...hero("p1", "ondil", ["source-vive", "lien-seve"]), hp: 55 }, heroPos: { x: 7, y: 5 } });
    ok(cast(s, "source-vive", { x: 7, y: 5 }));
    expect(unit(s, "p1").hp).toBe(60);
    end(s); end(s);
    unit(s, "p1").hp = 20;
    const before = unit(s, "m1").hp;
    ok(cast(s, "lien-seve", { x: 7, y: 4 }));
    expect(unit(s, "p1").hp).toBe(20 + Math.floor((before - unit(s, "m1").hp) / 2));
  });
  test("un choc fait 15 dégâts au plus", () => {
    const s = duel({ hero: hero("p1", "ondil", ["jet-vif", "ressac"]), heroPos: { x: 7, y: 2 }, monsters: [{ id: "epineux", pos: { x: 7, y: 0 } }] });
    ok(cast(s, "jet-vif", { x: 7, y: 0 }));
    expect(ok(cast(s, "ressac", { x: 7, y: 0 }))).toContainEqual({ type: "damaged", unit: "m1", amount: 15, absorbed: 0, cause: "collision" });
  });
  test("un combattant K.-O. libère sa case et la ligne de vue", () => {
    const s = duel({ monsters: [{ id: "epineux", pos: { x: 7, y: 5 } }, { id: "epineux", pos: { x: 7, y: 3 } }] });
    unit(s, "m1").hp = 1;
    expect(cast(s, "tison", { x: 7, y: 3 })).toEqual({ ok: false, reason: "no-line-of-sight" });
    ok(cast(s, "tison", { x: 7, y: 5 }));
    expect(activeUnits(s)).toHaveLength(2);
    // Une attaque ne part qu'une fois par tour, puis elle revient.
    expect(cast(s, "tison", { x: 7, y: 3 })).toEqual({ ok: false, reason: "cast-limit" });
    end(s); end(s);
    unit(s, "m2").pos = { x: 7, y: 4 };
    ok(cast(s, "tison", { x: 7, y: 4 }));
  });
  test("Source vive ne soigne que les alliés, une fois tous les 2 tours", () => {
    const s = duel({ hero: { ...hero("p1", "ondil", ["source-vive"]), hp: 10 }, monsters: [{ id: "epineux", pos: { x: 7, y: 5 } }] });
    unit(s, "m1").hp = 5;
    expect(cast(s, "source-vive", { x: 7, y: 5 })).toEqual({ ok: false, reason: "no-target" });
    ok(cast(s, "source-vive", { x: 7, y: 7 }));
    expect(unit(s, "p1").hp).toBeGreaterThan(10);
    end(s); end(s);
    expect(cast(s, "source-vive", { x: 7, y: 7 })).toEqual({ ok: false, reason: "cooldown" });
  });
  test("Grande marée blesse les ennemis et soigne le lanceur, à 2 cases ou moins", () => {
    const s = duel({ hero: { ...hero("p1", "ondil", ["grande-maree"]), hp: 20 }, monsters: [{ id: "crapierre", pos: { x: 8, y: 6 } }, { id: "crapierre", pos: { x: 7, y: 4 } }] });
    expect(cast(s, "grande-maree", { x: 8, y: 6 })).toEqual({ ok: false, reason: "out-of-range" });
    ok(cast(s, "grande-maree", { x: 7, y: 7 }));
    expect(unit(s, "p1").hp).toBeGreaterThan(20);
    expect(unit(s, "m1").hp).toBeLessThan(unit(s, "m1").maxHp);
    expect(unit(s, "m2").hp).toBe(unit(s, "m2").maxHp);
  });
  test("Séisme touche tout le monde sauf le lanceur", () => {
    const s = duel({ hero: hero("p1", "ammon", ["seisme"]), monsters: [{ id: "epineux", pos: { x: 7, y: 6 } }, { id: "epineux", pos: { x: 5, y: 7 } }] });
    unit(s, "m2").side = "players";
    ok(cast(s, "seisme", { x: 7, y: 7 }));
    expect(unit(s, "p1").hp).toBe(unit(s, "p1").maxHp);
    for (const id of ["m1", "m2"]) expect(unit(s, id).hp).toBeLessThan(unit(s, id).maxHp);
  });
  test("Courant : 2 PM tout de suite pour soi, au prochain tour pour un allié", () => {
    const s = duel({ hero: hero("p1", "ondil", ["courant"]), monsters: [{ id: "epineux", pos: { x: 7, y: 6 } }, { id: "epineux", pos: { x: 0, y: 0 } }] });
    ok(cast(s, "courant", { x: 7, y: 7 }));
    expect(unit(s, "p1").mp).toBe(5);
    end(s); end(s); end(s);
    unit(s, "m1").side = "players";
    ok(cast(s, "courant", { x: 7, y: 6 }));
    end(s);
    while (currentUnit(s)!.id !== "m1") end(s);
    expect(unit(s, "m1").mp).toBe(6);
  });
  test("Enracinement retire 2 PM, sans s'ajouter à Ronces", () => {
    const s = duel({ hero: hero("p1", "frondin", ["ronces", "enracinement"]) });
    ok(cast(s, "enracinement", { x: 7, y: 4 })); ok(cast(s, "ronces", { x: 7, y: 4 }));
    end(s);
    expect(unit(s, "m1").mp).toBe(2);
  });
  test("Pierre levée bloque la vue, le passage et les poussées, puis disparaît", () => {
    const arena = structuredClone(content.arenas.clairiere);
    const s = duel({ hero: hero("p1", "ammon", ["pierre-levee", "eclat-silex", "coup-epaule"]), monsters: [{ id: "epineux", pos: { x: 7, y: 4 } }] });
    expect(cast(s, "pierre-levee", { x: 7, y: 4 })).toEqual({ ok: false, reason: "cell-taken" });
    ok(cast(s, "pierre-levee", { x: 7, y: 5 }));
    expect(terrain(s).tiles[5]![7]).toBe("rock");
    expect(cast(s, "eclat-silex", { x: 7, y: 4 })).toEqual({ ok: false, reason: "no-line-of-sight" });
    expect(act(s, content, "p1", { type: "move", to: { x: 7, y: 5 } })).toEqual({ ok: false, reason: "unreachable" });
    unit(s, "m1").pos = { x: 7, y: 6 };
    expect(ok(cast(s, "coup-epaule", { x: 7, y: 6 }))).toContainEqual({ type: "damaged", unit: "m1", amount: 10, absorbed: 0, cause: "collision" });
    end(s); end(s);
    expect(s.stones).toHaveLength(1);
    end(s);
    expect(ok(act(s, content, "m1", { type: "endTurn" }))).toContainEqual({ type: "stoneGone", pos: { x: 7, y: 5 } });
    expect(terrain(s).tiles[5]![7]).toBe("floor");
    expect(content.arenas.clairiere).toEqual(arena);
  });
});
