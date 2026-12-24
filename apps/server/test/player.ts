import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { currentUnit } from "@mmo/game-core";
import type { Character, CombatState, Content, World } from "@mmo/game-core";
import { WORLD_ROOM } from "@mmo/protocol";
import type { FightUpdate, WorldView } from "@mmo/protocol";
import { expect } from "vitest";
import { rusher } from "../../../tools/bots.ts";

export const SECRET = "secret-de-test";
/** Un pas toutes les 60 ms : pas plus vite que le serveur, sinon les pas s'accumulent et le robot tourne autour de sa cible. */
export const STEP = 60;
export const wait = (ms: number) => new Promise((d) => setTimeout(d, ms));
export async function until(ok: () => boolean, what: string) {
  for (let i = 0; i < 300; i++) { if (ok()) return; await wait(20); }
  throw new Error(`Délai dépassé : ${what}`);
}

/** Un joueur connecté, qui sait marcher jusqu'à un groupe et se battre. */
export async function enter(port: number, name: string, content: Content, world: World) {
  const room: Room = await new Client(`http://localhost:${port}`).joinOrCreate(WORLD_ROOM, { mode: "login", name, password: SECRET });
  let hero: Character | null = null, fight: FightUpdate | null = null, updates = 0, seq = 0;
  room.onMessage("hero", (h: Character) => { hero = h; });
  room.onMessage("fight", (f: FightUpdate) => { fight = f; updates++; });
  for (const quiet of ["refused", "welcome", "notice", "fightLeft"]) room.onMessage(quiet, () => {});
  const me = () => (room.state as unknown as WorldView).players.get(room.sessionId)!;
  const last = () => fight;
  await until(() => hero !== null && me() !== undefined, "entrée");
  return {
    room, me, last,
    hero: () => hero!,
    far: (p: { x: number; y: number }) => Math.hypot(me().x - p.x, me().y - p.y),
    /** Marche tout droit vers un point, jusqu'à en être assez près. */
    async walk(to: { x: number; y: number }, reach = 0.5) {
      for (let i = 0; i < 400; i++) {
        const d = { x: to.x - me().x, y: to.y - me().y }, l = Math.hypot(d.x, d.y);
        if (l <= reach) return;
        room.send("move", { seq: ++seq, x: d.x / l, y: d.y / l });
        await wait(STEP);
      }
      throw new Error("Arrivée impossible");
    },
    async go(message: "enter" | "exit", building?: string) {
      const before = me().place;
      room.send(message, building ?? null);
      await until(() => me().place !== before, `${message} ${building ?? ""}`);
    },
    /** Marche tout droit vers un groupe et lance le combat. */
    async meet(target: number | { x: number; y: number } = 0) {
      fight = null;
      for (let i = 0; i < 400 && !last(); i++) {
        const g = typeof target === "number" ? world.groups[target]! : target, d = { x: g.x - me().x, y: g.y - me().y }, l = Math.hypot(d.x, d.y);
        // Arrivé pendant la protection de 3 secondes : on piétine, car seul un joueur qui bouge lance un combat.
        room.send("move", { seq: ++seq, ...(l < 0.4 ? { x: i % 2 ? 1 : -1, y: 0 } : { x: d.x / l, y: d.y / l }) });
        await wait(STEP);
      }
      expect(last()).not.toBeNull();
      room.send("fight", { type: "ready" });
      await until(() => last()!.state.phase === "active", "début");
    },
    /** Joue chaque tour jusqu'à la fin. */
    async play() {
      for (let i = 0; i < 200 && !last()!.outcome; i++) {
        await until(() => last()!.outcome !== undefined || last()!.state.order[last()!.state.turnIndex] === last()!.you, "mon tour");
        if (last()!.outcome) break;
        const u = last()!, s: CombatState = structuredClone({ ...u.state, arena: content.arenas[u.state.arena]!, rng: 0 });
        expect(currentUnit(s)!.id).toBe(u.you);
        const before = updates;
        room.send("fight", { type: "act", action: rusher(s, content) });
        await until(() => updates > before, "réponse");
      }
      return last()!.outcome!;
    },
  };
}
