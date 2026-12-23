import { randomInt, randomUUID } from "node:crypto";
import { Room, ServerError } from "@colyseus/core";
import type { Client } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import type { Character, CombatEvent, Content, Pos, Roamer, World } from "@mmo/game-core";
import {
  animationMs, applyOutcome, characterStats, cleanCommand, combatOutcomes, createCharacter, createRoamer, eatBerry, Fight, healAtCenter,
  isFree, roam, validSpells, walk, WALK_SPEED, WORLD_TICK_MS,
} from "@mmo/game-core";
import { AURA, CARE_REACH, cleanName, CONTACT, NAME, OUTDATED, validName } from "@mmo/protocol";
import type { FightOutcome, FightUpdate, JoinOptions, MoveInput, SharedState, ToClient } from "@mmo/protocol";

const Player = schema({
  name: t.string(), creature: t.string(), level: t.uint8(), x: t.float32(), y: t.float32(), seq: t.uint32(), moving: t.boolean(),
  online: t.boolean(), fight: t.string(),
}, "Player");
const Group = schema({ encounter: t.string(), x: t.float32(), y: t.float32() }, "Group");
const FightInfo = schema({
  encounter: t.string(), x: t.float32(), y: t.float32(), open: t.boolean(), seconds: t.uint8(), players: t.uint8(),
}, "FightInfo");
const WorldState = schema({ players: t.map(Player), groups: t.map(Group), fights: t.map(FightInfo) }, "WorldState");

/** Un joueur, connecté ou non. Gardé en mémoire tant que le serveur tourne. */
type Profile = {
  /** Identifiant public, le même après un rechargement de page. */
  id: string;
  name: string;
  creature: string;
  heroes: Map<string, Character>;
  pos: Pos;
  fight: string | null;
  /** Avant cette heure, toucher un monstre ne lance rien. */
  safeUntil: number;
};
type Session = { profile: Profile; client: Client; inputs: MoveInput[]; credit: number; still: number };
type Running = { fight: Fight; roamer: Roamer; closing: boolean };

/** Secondes pendant lesquelles un joueur déconnecté garde sa place. */
const GRACE = 20;
const GRACE_IN_FIGHT = 120;
const BURST = 6;
const RESPAWN_MS = 30_000;
const SAFE_MS = 3000;

export class WorldRoom extends Room {
  override maxClients = 50;
  override autoDispose = false;
  /** Dix envois par seconde suffisent : le navigateur lisse les mouvements. */
  override patchRate = 100;
  override maxMessagesPerSecond = 60;
  override state = new WorldState();
  private world!: World;
  private content!: Content;
  private version: string | null = null;
  private profiles = new Map<string, Profile>();
  private sessions = new Map<string, Session>();
  private fights = new Map<string, Running>();
  private roamers: Roamer[] = [];
  /** Groupes hors de la carte, avec leur heure de retour. */
  private away = new Map<string, number>();
  private dice = { rng: Date.now() >>> 0 };

  override messages = {
    move: (client: Client, input: MoveInput) => {
      const s = this.sessions.get(client.sessionId);
      if (!s || !input || ![input.seq, input.x, input.y].every(Number.isFinite)) return;
      if (s.inputs.length < 20) s.inputs.push({ seq: input.seq >>> 0, x: input.x, y: input.y });
    },
    joinFight: (client: Client, id: unknown) => {
      const p = this.sessions.get(client.sessionId)?.profile;
      if (!p || typeof id !== "string") return;
      const running = this.fights.get(id);
      const info = this.state.fights.get(id);
      if (p.fight) return this.tell(client, "refused", "busy");
      if (!running || !info || Math.hypot(info.x - p.pos.x, info.y - p.pos.y) > AURA) return this.tell(client, "refused", "too-far");
      this.enter(id, running, p, client);
    },
    fight: (client: Client, raw: unknown) => {
      const p = this.sessions.get(client.sessionId)?.profile;
      const command = cleanCommand(raw);
      const running = p?.fight ? this.fights.get(p.fight) : undefined;
      if (!p || !command || !running) return;
      if (command.type === "leave") return this.quit(p);
      const result = running.fight.command(p.id, command, Date.now());
      if (result.ok) this.publish(p.fight!, running, result.events);
      else this.tell(client, "refused", result.reason);
    },
    sync: (client: Client) => {
      const p = this.sessions.get(client.sessionId)?.profile;
      if (p) this.resume(p, client);
    },
    spells: (client: Client, raw: unknown) => {
      const s = this.sessions.get(client.sessionId);
      if (!s || s.profile.fight || !Array.isArray(raw) || !raw.every((x) => typeof x === "string")) return;
      if (!validSpells(raw, this.content) || !raw.every((id) => this.isPlayerSpell(id))) return;
      const h = this.hero(s.profile);
      h.spells = [...raw];
      this.tell(client, "hero", h);
    },
    berry: (client: Client) => {
      const s = this.sessions.get(client.sessionId);
      if (!s || s.profile.fight) return;
      eatBerry(this.hero(s.profile), this.content);
      this.tell(client, "hero", this.hero(s.profile));
    },
    heal: (client: Client) => {
      const s = this.sessions.get(client.sessionId);
      if (!s || s.profile.fight) return;
      const door = this.careDoor();
      if (Math.hypot(door.x - s.profile.pos.x, door.y - s.profile.pos.y) > CARE_REACH) return this.tell(client, "refused", "too-far");
      healAtCenter(this.hero(s.profile), this.content);
      this.tell(client, "hero", this.hero(s.profile));
    },
  };

  override onCreate(options: { world: World; content: Content; version: string | null }) {
    this.version = options.version;
    this.world = options.world;
    this.content = options.content;
    for (const spawn of this.world.groups) {
      const r = createRoamer(spawn);
      this.roamers.push(r);
      this.showGroup(r);
    }
    this.setSimulationInterval(() => this.tick(Date.now()), WORLD_TICK_MS);
  }

  override onJoin(client: Client, options: JoinOptions) {
    if (this.version && options?.version !== this.version) throw new ServerError(426, OUTDATED);
    const name = cleanName(options?.name);
    if (!validName(name)) throw new ServerError(400, `Choisis un nom de ${NAME.min} à ${NAME.max} lettres ou chiffres.`);
    if (typeof options.creature !== "string" || !Object.hasOwn(this.content.creatures, options.creature)) throw new ServerError(400, "Cette créature n'existe pas.");
    const key = typeof options.key === "string" && options.key.length >= 16 && options.key.length <= 64 ? options.key : null;
    if (!key) throw new ServerError(400, "Recharge la page puis réessaie.");
    const known = this.profiles.get(key);
    // Même clé : c'est le même joueur, sa nouvelle connexion remplace l'ancienne.
    for (const [id, s] of this.sessions) if (s.profile === known) this.drop(id, true);
    const taken = [...this.sessions.values()].some((s) => s.profile.name.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"));
    if (taken) throw new ServerError(409, "Ce nom est déjà pris par un joueur connecté.");
    const profile = known ?? { id: randomUUID(), name, creature: options.creature, heroes: new Map(), pos: this.near(this.world.spawn), fight: null, safeUntil: 0 };
    this.profiles.set(key, profile);
    // En plein combat, on garde la créature qui se bat.
    if (!profile.fight) Object.assign(profile, { name, creature: options.creature });
    this.sessions.set(client.sessionId, { profile, client, inputs: [], credit: BURST, still: 9 });
    const p = new Player();
    Object.assign(p, {
      name: profile.name, creature: profile.creature, level: this.hero(profile).level, x: profile.pos.x, y: profile.pos.y, seq: 0,
      moving: false, online: true, fight: profile.fight ?? "",
    });
    this.state.players.set(client.sessionId, p);
    this.tell(client, "hero", this.hero(profile));
    this.resume(profile, client);
  }

  override async onDrop(client: Client) {
    const p = this.state.players.get(client.sessionId);
    const s = this.sessions.get(client.sessionId);
    if (!p || !s) return;
    p.online = false;
    p.moving = false;
    await this.allowReconnection(client, s.profile.fight ? GRACE_IN_FIGHT : GRACE);
  }
  override onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    const s = this.sessions.get(client.sessionId);
    if (!p || !s) return;
    p.online = true;
    s.client = client;
    s.inputs = [];
    this.tell(client, "hero", this.hero(s.profile));
    this.resume(s.profile, client);
  }
  override onLeave(client: Client) {
    const s = this.sessions.get(client.sessionId);
    if (!s) return;
    this.drop(client.sessionId, false);
    if (s.profile.fight) this.quit(s.profile);
  }

  // ---------- Joueurs ----------

  private tell<T extends keyof ToClient>(client: Client, type: T, message: ToClient[T]) { client.send(type, message); }
  private sessionOf(p: Profile) { return [...this.sessions.values()].find((s) => s.profile === p); }
  private viewOf(p: Profile) { for (const [id, s] of this.sessions) if (s.profile === p) return this.state.players.get(id); return undefined; }

  private hero(p: Profile): Character {
    let h = p.heroes.get(p.creature);
    if (!h) {
      const spells = Object.keys(this.content.spells).filter((id) => this.isPlayerSpell(id)).slice(0, this.content.rules.equippedSpells);
      p.heroes.set(p.creature, h = createCharacter(this.content, { id: p.id, name: p.name, creature: p.creature, spells }));
    }
    h.name = p.name;
    return h;
  }
  private isPlayerSpell(id: string) { return !Object.values(this.content.monsters).some((m) => m.spells.includes(id)); }

  private careDoor(): Pos {
    const b = this.world.buildings.find((x) => x.kind === "care")!;
    return { x: b.x + b.w / 2, y: b.y + b.h + 0.5 };
  }
  /** Une place libre autour d'un point, pour ne pas empiler les joueurs. */
  private near(at: Pos): Pos {
    for (let i = 0; i < 30; i++) {
      const p = { x: at.x + randomInt(-20, 21) / 10, y: at.y + randomInt(0, 21) / 10 };
      if (isFree(this.world, p)) return p;
    }
    return { ...at };
  }

  private drop(id: string, disconnect: boolean) {
    this.sessions.delete(id);
    this.state.players.delete(id);
    if (disconnect) this.clients.getById(id)?.leave(4001);
  }

  // ---------- Combats ----------

  private showGroup(r: Roamer) {
    const g = new Group();
    Object.assign(g, { encounter: r.encounter, x: r.x, y: r.y });
    this.state.groups.set(r.id, g);
  }

  private open(r: Roamer, p: Profile, client: Client) {
    const id = randomUUID().slice(0, 8);
    const running: Running = { fight: new Fight(this.content, r.encounter, randomInt(2 ** 32), Date.now()), roamer: r, closing: false };
    this.fights.set(id, running);
    this.away.set(r.id, Infinity);
    this.state.groups.delete(r.id);
    const info = new FightInfo();
    Object.assign(info, { encounter: r.encounter, x: r.x, y: r.y, open: true, seconds: this.content.rules.prepSeconds, players: 0 });
    this.state.fights.set(id, info);
    this.enter(id, running, p, client);
  }

  private enter(id: string, running: Running, p: Profile, client: Client) {
    const result = running.fight.join(this.hero(p));
    if (!result.ok) return this.tell(client, "refused", result.reason);
    p.fight = id;
    const view = this.viewOf(p);
    if (view) { view.fight = id; view.moving = false; }
    this.publish(id, running, result.events, p);
  }

  /** Envoie la suite du combat à chaque participant, puis le clôt s'il est fini. */
  private publish(id: string, running: Running, events: CombatEvent[], newcomer?: Profile) {
    const { fight } = running;
    const info = this.state.fights.get(id);
    if (info) { info.open = fight.state.phase === "preparation"; info.players = fight.players.length; }
    const ended = fight.state.phase === "ended";
    const results = ended ? this.settle(running, animationMs(events)) : null;
    for (const s of this.sessions.values()) {
      if (s.profile.fight !== id) continue;
      this.tell(s.client, "fight", this.update(running, s.profile, events, s.profile === newcomer, results?.get(s.profile.id)));
      if (ended) this.tell(s.client, "hero", this.hero(s.profile));
    }
    if (!ended) return;
    for (const p of this.profiles.values()) if (p.fight === id) this.release(p);
    this.close(id, running, fight.state.winner === "players" ? RESPAWN_MS : 0);
  }

  private update(running: Running, p: Profile, events: CombatEvent[], fresh: boolean, outcome?: FightOutcome): FightUpdate {
    const { arena, rng: _, ...rest } = running.fight.state;
    const state: SharedState = { ...rest, arena: arena.id };
    return { fresh, you: p.id, state, events, remainingMs: Math.max(0, running.fight.deadline - Date.now()), ...(outcome ? { outcome } : {}) };
  }

  /** Applique le résultat aux personnages : une seule fois, au moment où le combat finit. */
  private settle(running: Running, animation: number): Map<string, FightOutcome> {
    const out = new Map<string, FightOutcome>();
    for (const o of combatOutcomes(running.fight.state, this.content)) {
      const p = [...this.profiles.values()].find((x) => x.id === o.id && x.fight && this.fights.get(x.fight) === running);
      if (!p) continue;
      out.set(o.id, this.reward(p, o, animation));
    }
    return out;
  }
  private reward(p: Profile, o: { won: boolean; hp: number; xp: number; berry: boolean; id: string }, animation: number): FightOutcome {
    const h = this.hero(p);
    const before = h.level;
    applyOutcome(h, o, this.content);
    if (!o.won) p.pos = this.near(this.careDoor());
    p.safeUntil = Date.now() + animation + SAFE_MS;
    return { won: o.won, xp: o.xp, hp: h.hp, berry: o.berry, level: h.level, levelUp: h.level > before };
  }

  private release(p: Profile) {
    p.fight = null;
    const view = this.viewOf(p);
    if (view) Object.assign(view, { fight: "", level: this.hero(p).level, x: p.pos.x, y: p.pos.y });
  }

  /** Départ volontaire, ou absence trop longue. Avant le début c'est sans conséquence, ensuite c'est une défaite. */
  private quit(p: Profile) {
    const id = p.fight!;
    const running = this.fights.get(id);
    if (!running) return;
    const early = running.fight.state.phase === "preparation";
    const client = this.sessionOf(p)?.client;
    const result = running.fight.command(p.id, { type: "leave" }, Date.now());
    if (!result.ok) return;
    if (early) {
      p.safeUntil = Date.now() + SAFE_MS;
      this.release(p);
      if (client) this.tell(client, "fightLeft", null);
    } else {
      const outcome = this.reward(p, { id: p.id, won: false, hp: characterStats(this.hero(p), this.content).maxHp, xp: 0, berry: false }, 0);
      if (client) {
        this.tell(client, "fight", this.update(running, p, [], false, outcome));
        this.tell(client, "hero", this.hero(p));
      }
      this.release(p);
    }
    this.publish(id, running, result.events);
  }

  private resume(p: Profile, client: Client) {
    const running = p.fight ? this.fights.get(p.fight) : undefined;
    if (running) this.tell(client, "fight", this.update(running, p, [], true));
  }

  private close(id: string, running: Running, respawnMs: number) {
    this.fights.delete(id);
    this.state.fights.delete(id);
    Object.assign(running.roamer, { x: running.roamer.home.x, y: running.roamer.home.y, target: null, waitMs: 0 });
    this.away.set(running.roamer.id, Date.now() + respawnMs);
  }

  // ---------- Boucle ----------

  private tick(now: number) {
    for (const [id, s] of this.sessions) this.movePlayer(id, s, now);
    for (const [id, running] of this.fights) {
      const online = (unit: string) => [...this.sessions].some(([sid, s]) => s.profile.id === unit && this.state.players.get(sid)?.online);
      const events = running.fight.update(now, online);
      if (events) this.publish(id, running, events);
      const info = this.state.fights.get(id);
      if (info?.open) info.seconds = Math.max(0, Math.ceil((running.fight.deadline - now) / 1000));
    }
    for (const r of this.roamers) {
      const back = this.away.get(r.id);
      if (back !== undefined) {
        if (now < back) continue;
        this.away.delete(r.id);
        this.showGroup(r);
      }
      roam(this.world, r, this.dice);
      const g = this.state.groups.get(r.id)!;
      // Au vingtième de tuile près, pour n'envoyer que les vrais déplacements.
      g.x = Math.round(r.x * 20) / 20;
      g.y = Math.round(r.y * 20) / 20;
    }
  }

  private movePlayer(id: string, s: Session, now: number) {
    const p = this.state.players.get(id)!;
    const profile = s.profile;
    // Un pas gagné par tick : envoyer plus de messages ne fait pas aller plus vite.
    s.credit = Math.min(BURST, s.credit + 1);
    let moved = false;
    while (s.inputs.length > 0 && (s.credit > 0 || profile.fight)) {
      const input = s.inputs.shift()!;
      p.seq = input.seq;
      if (profile.fight) continue;
      s.credit--;
      const next = walk(this.world, profile.pos, input, WALK_SPEED);
      moved ||= next.x !== profile.pos.x || next.y !== profile.pos.y;
      profile.pos = next;
    }
    p.x = profile.pos.x;
    p.y = profile.pos.y;
    s.still = moved ? 0 : s.still + 1;
    p.moving = s.still < 3;
    // Seul un joueur qui avance vers les monstres lance un combat.
    if (!moved || now < profile.safeUntil) return;
    const touched = this.roamers.find((r) => !this.away.has(r.id) && Math.hypot(r.x - profile.pos.x, r.y - profile.pos.y) < CONTACT);
    if (touched) this.open(touched, profile, s.client);
  }
}
