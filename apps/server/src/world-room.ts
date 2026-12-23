import { Room, ServerError } from "@colyseus/core";
import type { Client } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import type { Content, Pos, Roamer, World } from "@mmo/game-core";
import { createRoamer, roam, walk, WALK_SPEED, WORLD_TICK_MS } from "@mmo/game-core";
import { cleanName, NAME, validName } from "@mmo/protocol";
import type { JoinOptions, MoveInput } from "@mmo/protocol";

const Player = schema({
  name: t.string(), creature: t.string(), x: t.float32(), y: t.float32(), seq: t.uint32(), moving: t.boolean(), online: t.boolean(),
}, "Player");
const Group = schema({ encounter: t.string(), x: t.float32(), y: t.float32() }, "Group");
const WorldState = schema({ players: t.map(Player), groups: t.map(Group) }, "WorldState");

/** Ce que le serveur garde pour lui, jamais envoyé aux autres joueurs. */
type Session = { key: string; pos: Pos; inputs: MoveInput[]; credit: number; still: number };

/** Secondes pendant lesquelles un joueur déconnecté garde sa place. */
const GRACE = 20;
const BURST = 6;

export class WorldRoom extends Room {
  override maxClients = 50;
  override autoDispose = false;
  /** Dix envois par seconde suffisent : le navigateur lisse les mouvements. */
  override patchRate = 100;
  override maxMessagesPerSecond = 60;
  override state = new WorldState();
  private world!: World;
  private content!: Content;
  private sessions = new Map<string, Session>();
  private lastPositions = new Map<string, Pos>();
  private roamers: Roamer[] = [];
  private dice = { rng: Date.now() >>> 0 };

  override messages = {
    move: (client: Client, input: MoveInput) => {
      const s = this.sessions.get(client.sessionId);
      if (!s || !input || ![input.seq, input.x, input.y].every(Number.isFinite)) return;
      if (s.inputs.length < 20) s.inputs.push({ seq: input.seq >>> 0, x: input.x, y: input.y });
    },
  };

  override onCreate(options: { world: World; content: Content }) {
    this.world = options.world;
    this.content = options.content;
    for (const spawn of this.world.groups) {
      this.roamers.push(createRoamer(spawn));
      const g = new Group();
      g.encounter = spawn.encounter;
      g.x = spawn.x;
      g.y = spawn.y;
      this.state.groups.set(spawn.id, g);
    }
    this.setSimulationInterval(() => this.tick(), WORLD_TICK_MS);
  }

  override onJoin(client: Client, options: JoinOptions) {
    const name = cleanName(options?.name);
    if (!validName(name)) throw new ServerError(400, `Choisis un nom de ${NAME.min} à ${NAME.max} lettres ou chiffres.`);
    if (!Object.hasOwn(this.content.creatures, options.creature)) throw new ServerError(400, "Cette créature n'existe pas.");
    const key = typeof options.key === "string" && options.key.length >= 16 && options.key.length <= 64 ? options.key : null;
    if (!key) throw new ServerError(400, "Recharge la page puis réessaie.");
    // Même clé : c'est le même joueur, sa nouvelle connexion remplace l'ancienne.
    for (const [id, s] of this.sessions) if (s.key === key) this.remove(id, true);
    const taken = [...this.state.players.values()].some((p) => p.name.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"));
    if (taken) throw new ServerError(409, "Ce nom est déjà pris par un joueur connecté.");
    const pos = this.lastPositions.get(key) ?? { ...this.world.spawn };
    this.sessions.set(client.sessionId, { key, pos: { ...pos }, inputs: [], credit: BURST, still: 9 });
    const p = new Player();
    p.name = name;
    p.creature = options.creature;
    p.x = pos.x;
    p.y = pos.y;
    p.seq = 0;
    p.moving = false;
    p.online = true;
    this.state.players.set(client.sessionId, p);
  }

  override async onDrop(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    p.online = false;
    p.moving = false;
    await this.allowReconnection(client, GRACE);
  }
  override onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.online = true;
  }
  override onLeave(client: Client) { this.remove(client.sessionId, false); }

  private remove(id: string, disconnect: boolean) {
    const s = this.sessions.get(id);
    if (s) this.lastPositions.set(s.key, s.pos);
    this.sessions.delete(id);
    this.state.players.delete(id);
    if (disconnect) this.clients.getById(id)?.leave(4001);
  }

  private tick() {
    for (const [id, s] of this.sessions) {
      const p = this.state.players.get(id)!;
      // Un pas gagné par tick : envoyer plus de messages ne fait pas aller plus vite.
      s.credit = Math.min(BURST, s.credit + 1);
      let moved = false;
      while (s.credit > 0 && s.inputs.length > 0) {
        const input = s.inputs.shift()!;
        s.credit--;
        const next = walk(this.world, s.pos, input, WALK_SPEED);
        moved ||= next.x !== s.pos.x || next.y !== s.pos.y;
        s.pos = next;
        p.seq = input.seq;
      }
      p.x = s.pos.x;
      p.y = s.pos.y;
      s.still = moved ? 0 : s.still + 1;
      p.moving = s.still < 3;
    }
    for (const r of this.roamers) {
      roam(this.world, r, this.dice);
      const g = this.state.groups.get(r.id)!;
      // Au vingtième de tuile près, pour n'envoyer que les vrais déplacements.
      g.x = Math.round(r.x * 20) / 20;
      g.y = Math.round(r.y * 20) / 20;
    }
  }
}
