import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { ESSAI_ROOM, smart } from "@mmo/game-core/essai";
import type { Fight, Lobby, Played, Started } from "@mmo/game-core/essai";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGameServer } from "../src/app.ts";
import { until, wait } from "./player.ts";

const server = createGameServer(), port = 25_741;
beforeAll(() => server.listen(port));
afterAll(() => server.gracefullyShutdown(false));

function follow(room: Room) {
  const s = { room, lobby: null as Lobby | null, fight: null as Fight | null, unit: "", played: 0 };
  room.onMessage("lobby", (l: Lobby) => { s.lobby = l; });
  room.onMessage("started", (m: Started) => { s.fight = m.fight; s.unit = m.units[room.sessionId] ?? ""; });
  room.onMessage("played", (p: Played) => { s.fight = p.after; s.played++; });
  room.onMessage("chosen", () => {});
  return s;
}
const client = () => new Client(`http://localhost:${port}`);

test("deux joueurs avec un code : tours simultanés jusqu'au bout, puis le salon reste ouvert", { timeout: 30_000 }, async () => {
  const a = follow(await client().create(ESSAI_ROOM, { name: "Lewis", hero: "ammon" }));
  await until(() => a.lobby !== null, "salon");
  expect(a.lobby!.code).toMatch(/^[A-Z]{4}$/);
  const b = follow(await client().joinById(a.lobby!.code, { name: "Magz", hero: "ondil" }));
  await until(() => a.lobby?.players.length === 2, "deux joueurs");
  a.room.send("fight", "facile");
  a.room.send("start");
  await until(() => a.fight !== null && b.fight !== null, "départ");
  expect([a.unit, b.unit]).toEqual(["h0", "h1"]);
  expect(a.fight!.rng).toBe(0);
  // Un seul a choisi : le tour attend l'autre. Un second envoi ou un vieux tour ne compte pas.
  a.room.send("turn", { round: 1, steps: smart(a.fight!, "h0") });
  a.room.send("turn", { round: 1, steps: [] });
  b.room.send("turn", { round: 7, steps: [] });
  await wait(150);
  expect(a.played).toBe(0);
  b.room.send("turn", { round: 1, steps: smart(b.fight!, "h1") });
  await until(() => a.played === 1 && b.played === 1, "premier tour");
  expect(a.fight).toEqual(b.fight);
  for (let i = 0; i < 40 && !a.fight!.over; i++) {
    const n = a.played;
    for (const s of [a, b]) s.room.send("turn", { round: s.fight!.round, steps: smart(s.fight!, s.unit) });
    await until(() => a.played > n && b.played > n, "tour suivant");
  }
  expect(a.fight!.over).toBe("won");
  await until(() => a.lobby?.playing === false, "salon rouvert");
  // Magz part en plein combat : l'ordinateur prend sa place, Lewis continue sans attendre.
  a.room.send("start");
  await until(() => a.fight!.over === null, "second combat");
  await b.room.leave();
  const n = a.played;
  a.room.send("turn", { round: 1, steps: [] });
  await until(() => a.played > n, "tour avec le remplaçant");
  await a.room.leave();
});
test("un code inconnu ou un nom vide est refusé", async () => {
  await expect(client().joinById("ZZZZ", { name: "Magz" })).rejects.toThrow();
  await expect(client().create(ESSAI_ROOM, { name: " " })).rejects.toThrow(/Choisis un nom/);
});
