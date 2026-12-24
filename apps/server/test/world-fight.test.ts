import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadWorld } from "@mmo/content";
import { act, currentUnit } from "@mmo/game-core";
import type { Character, CombatState, FightCommand } from "@mmo/game-core";
import { WORLD_ROOM } from "@mmo/protocol";
import type { FightUpdate, WorldView } from "@mmo/protocol";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";

// Monde de test : on arrive à côté d'un Épineux solitaire presque immobile et déjà affaibli.
const content = loadContent();
content.monsters.epineux!.hp = 8;
content.rules.berryDropChance = 1;
const world = loadWorld(content);
const target = world.groups[0]!;
world.groups = [{ ...target, radius: 0 }];
world.spawn = { x: target.x, y: target.y + 2 };
const port = 25680;
const server = createGameServer(content, world);
beforeAll(async () => { await server.listen(port); });
afterAll(async () => { await server.gracefullyShutdown(false); });

type Player = { room: Room; fights: FightUpdate[]; hero: Character; refused: string[]; left: number; seq: number; token: string };
const players: Player[] = [];
afterEach(async () => { await Promise.all(players.splice(0).map((p) => p.room.leave().catch(() => 0))); await wait(100); });
const wait = (ms: number) => new Promise((d) => setTimeout(d, ms));
async function until(ok: () => boolean, what: string) {
  for (let i = 0; i < 200; i++) { if (ok()) return; await wait(20); }
  throw new Error(`Délai dépassé : ${what}`);
}
async function join(name: string, creature = "cendrel", token?: string): Promise<Player> {
  const options = token ? { mode: "token", token } : { mode: "create", name, password: "secret-de-test", creature };
  const room: Room = await new Client(`http://localhost:${port}`).joinOrCreate(WORLD_ROOM, options);
  const p = { room, fights: [], hero: null as unknown as Character, refused: [], left: 0, seq: 0, token: token ?? "" } as Player;
  room.onMessage("hero", (h: Character) => { p.hero = h; });
  room.onMessage("welcome", (w: { token: string | null }) => { if (w.token) p.token = w.token; });
  room.onMessage("fight", (f: FightUpdate) => { p.fights.push(f); });
  room.onMessage("refused", (r: string) => { p.refused.push(r); });
  room.onMessage("fightLeft", () => { p.left++; });
  players.push(p);
  await until(() => p.hero !== null && view(p).players?.get(room.sessionId) !== undefined, "entrée");
  return p;
}
const view = (p: Player) => p.room.state as unknown as WorldView;
const me = (p: Player) => view(p).players.get(p.room.sessionId)!;
const last = (p: Player) => p.fights.at(-1)!;
const command = (p: Player, c: FightCommand) => p.room.send("fight", c);
const step = (p: Player, x: number, y: number) => p.room.send("move", { seq: ++p.seq, x, y });
async function touch(p: Player) {
  for (let i = 0; i < 80 && p.fights.length === 0; i++) { step(p, target.x - me(p).x, target.y - me(p).y); await wait(50); }
  await until(() => p.fights.length > 0, "début du combat");
}
/** Chaque joueur avance et lance Tison dès que possible. */
async function playToEnd(all: Player[]) {
  for (let i = 0; i < 300; i++) {
    if (all.every((p) => p.fights.some((f) => f.outcome))) return;
    const p = all.find((x) => !x.fights.some((f) => f.outcome) && last(x).state.phase === "active" && last(x).state.order[last(x).state.turnIndex] === last(x).you);
    if (p) {
      const u = last(p);
      const s: CombatState = structuredClone({ ...u.state, arena: content.arenas[u.state.arena]!, rng: 0 });
      const mine = currentUnit(s)!;
      const foe = s.units.find((x) => x.side === "monsters" && x.hp > 0)!;
      const count = p.fights.length;
      const cast = { type: "cast", spell: "tison", target: foe.pos } as const;
      const steps = [{ ...foe.pos, y: foe.pos.y + 3 }, { x: mine.pos.x, y: mine.pos.y - 3 }, { x: mine.pos.x, y: mine.pos.y - 1 }];
      const go = steps.find((to) => act(structuredClone(s), content, mine.id, { type: "move", to }).ok);
      if (act(structuredClone(s), content, mine.id, cast).ok) command(p, { type: "act", action: cast });
      else if (go) command(p, { type: "act", action: { type: "move", to: go } });
      else command(p, { type: "act", action: { type: "endTurn" } });
      await until(() => p.fights.length > count, "réponse du serveur");
    } else await wait(20);
  }
  throw new Error("Combat trop long");
}
test("toucher un groupe ouvre un combat, un allié rejoint par l'aura, et la victoire est partagée", async () => {
  const a = await join("Alice"), b = await join("Bruno", "ondil");
  await touch(a);
  expect(last(a)).toMatchObject({ fresh: true, state: { phase: "preparation" } });
  expect(JSON.stringify(last(a))).not.toContain("rng");
  await until(() => view(b).fights.size === 1 && view(b).groups.size === 0, "aura visible");
  const [id, info] = [...view(b).fights][0]!;
  expect(info).toMatchObject({ open: true, players: 1 });
  b.room.send("joinFight", id);
  await until(() => b.fights.length > 0 && last(a).state.units.length === 3, "allié présent");
  // Pendant le combat, on ne bouge plus dans le monde.
  const y = me(b).y;
  for (let i = 0; i < 5; i++) step(b, 0, 1);
  await wait(200);
  expect(me(b).y).toBe(y);
  command(a, { type: "ready" });
  await wait(100);
  expect(last(a).state.phase).toBe("preparation");
  command(b, { type: "ready" });
  await until(() => last(b).state.phase === "active", "début des tours");
  b.room.send("spells", ["tison"]);
  await playToEnd([a, b]);
  for (const p of [a, b]) {
    const o = p.fights.find((f) => f.outcome)!.outcome!;
    expect(o).toMatchObject({ won: true, xp: 15, coins: 2, berry: true });
    expect(p.hero).toMatchObject({ xp: 15, coins: 2, hp: o.hp, berries: 4 });
    expect(p.hero.spells).toHaveLength(3);
  }
  await until(() => view(a).fights.size === 0 && me(a).fight === "", "retour au monde");
  expect(view(a).groups.size).toBe(0);
}, 30_000);

test("quitter la préparation est gratuit ; abandonner ensuite ramène au centre de soin", async () => {
  // Le groupe battu au test précédent revient au bout de 30 secondes.
  const p = await join("Chloé");
  await until2(() => view(p).groups.size === 1);
  await touch(p);
  command(p, { type: "leave" });
  await until(() => p.left === 1 && view(p).fights.size === 0 && view(p).groups.size === 1, "retour du groupe");
  expect(p.fights.some((f) => f.outcome)).toBe(false);
  await wait(3100);
  p.fights.length = 0;
  await touch(p);
  command(p, { type: "ready" });
  await until(() => last(p).state.phase === "active", "début");
  command(p, { type: "leave" });
  await until(() => p.fights.some((f) => f.outcome), "défaite");
  expect(last(p).outcome).toMatchObject({ won: false, xp: 0, hp: 50 });
  const care = world.buildings.find((b) => b.kind === "care")!;
  await until(() => Math.hypot(me(p).x - care.x - care.w / 2, me(p).y - care.y - care.h) < 4, "centre de soin");
}, 60_000);

test("recharger la page en plein combat y ramène", async () => {
  const p = await join("Denis");
  await touch(p);
  const again = await join("Denis", undefined, p.token);
  await until(() => again.fights.length > 0, "reprise");
  expect(last(again)).toMatchObject({ fresh: true, you: last(p).you, state: { phase: "preparation" } });
  again.fights.length = 0;
  again.room.send("sync", null);
  await until(() => again.fights.length === 1 && last(again).fresh, "renvoi du combat");
  command(again, { type: "leave" });
  await until(() => again.left === 1, "sortie");
}, 30_000);

test("rejoindre de trop loin, se soigner de trop loin ou tricher sur les sorts est refusé", async () => {
  const a = await join("Emma"), b = await join("Farid");
  for (let i = 0; i < 40; i++) { step(b, 0.2, 1); await wait(50); }
  await touch(a);
  await until(() => view(b).fights.size === 1, "aura");
  b.room.send("joinFight", [...view(b).fights.keys()][0]);
  b.room.send("enter", "soin");
  await until(() => b.refused.length === 2, "refus");
  expect(b.refused).toEqual(["too-far", "too-far"]);
  const before = b.hero.spells;
  b.room.send("spells", ["griffe-ronce"]);
  b.room.send("spells", ["tison", "tison"]);
  b.room.send("fight", { type: "ready" });
  await wait(150);
  expect(b.hero.spells).toEqual(before);
  b.room.send("spells", ["ronces"]);
  b.room.send("spells", ["souffle-ardent", "tison"]);
  await until(() => b.hero.spells.length === 2, "sorts changés");
  expect(b.hero.spells).toEqual(["souffle-ardent", "tison"]);
  command(a, { type: "leave" });
  await until(() => a.left === 1, "sortie");
}, 30_000);

test("option automatique : entre seul dans le combat du groupe, une fois dans l'aura seulement", async () => {
  const a = await join("Gil"), b = await join("Hugo");
  let from = "";
  b.room.onMessage("invited", (i: { from: string }) => { from = i.from; });
  a.room.send("invite", me(b).id);
  await until(() => from !== "", "invitation");
  b.room.send("answer", { from, accept: true });
  b.room.send("autoJoin", true);
  await until(() => me(b).party !== "" && me(a).party === me(b).party, "groupe formé");
  // Hugo s'éloigne : il n'est pas téléporté.
  for (let i = 0; i < 40; i++) { step(b, 0.2, 1); await wait(50); }
  await touch(a);
  await wait(300);
  expect(b.fights).toHaveLength(0);
  for (let i = 0; i < 60 && b.fights.length === 0; i++) { step(b, -0.2, -1); await wait(50); }
  await until(() => b.fights.length > 0 && last(a).state.units.length === 3, "entrée automatique");
  // S'il quitte la préparation, il n'y est pas ramené de force.
  command(b, { type: "leave" });
  await until(() => b.left === 1, "sortie");
  const count = b.fights.length;
  await wait(400);
  expect(b.fights).toHaveLength(count);
  command(a, { type: "leave" });
  await until(() => a.left === 1, "sortie");
}, 40_000);

async function until2(ok: () => boolean) { for (let i = 0; i < 400; i++) { if (ok()) return; await wait(100); } throw new Error("Le groupe n'est pas revenu"); }
