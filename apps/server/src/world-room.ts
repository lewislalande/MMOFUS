import { randomInt, randomUUID } from "node:crypto";
import { checkPassword, hashPassword, hashToken, newToken, Throttle } from "./auth.ts";
import { nameKey } from "./store.ts";
import type { Account, Store } from "./store.ts";
import { Room, ServerError } from "@colyseus/core";
import type { Client } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import type { BuildingKind, Character, CombatEvent, Content, Interior, Pos, Roamer, World } from "@mmo/game-core";
import {
  acceptQuest, animationMs, canTravel, chooseTalent, nearestDoor, openCenters, recordTravel, recordWin, applyOutcome, characterStats, cleanCommand, clearRoom, combatOutcomes, createCharacter, doorOf,
  buyItem, eatBerry, equipSpells, Fight, finishQuest, gatherOres, healAtCenter, improveSpell, isFree, learnSpell, nextRandom, questLoot, repairCharacter, resetPoints, roam,
  setGem, spendStat, takeGem, upgradeGem, useItem, walk, WALK_SPEED, winGem, WORLD_TICK_MS,
} from "@mmo/game-core";
import { AURA, CARE_REACH, cleanName, CONTACT, EXPIRED, NAME, OUTDATED, PARTY_MAX, PASSWORD, TALK_REACH, validName } from "@mmo/protocol";
import { clearedRooms, Place, placeFor } from "./places.ts";
import type { FightOutcome, FightUpdate, JoinOptions, MoveInput, SharedState, ToClient } from "@mmo/protocol";

const Player = schema({
  name: t.string(), creature: t.string(), level: t.uint8(), x: t.float32(), y: t.float32(), seq: t.uint32(), moving: t.boolean(),
  online: t.boolean(), fight: t.string(), id: t.string(), party: t.string(), place: t.string(), title: t.string(),
}, "Player");
const Group = schema({ encounter: t.string(), x: t.float32(), y: t.float32(), place: t.string() }, "Group");
const FightInfo = schema({
  encounter: t.string(), x: t.float32(), y: t.float32(), open: t.boolean(), seconds: t.uint16(), players: t.uint8(), place: t.string(),
}, "FightInfo");
const PlaceInfo = schema({ cleared: t.string() }, "PlaceInfo");
const WorldState = schema({ players: t.map(Player), groups: t.map(Group), fights: t.map(FightInfo), places: t.map(PlaceInfo) }, "WorldState");

/** Un joueur déjà venu depuis le démarrage du serveur, connecté ou non. */
type Profile = {
  /** Identifiant public, le même d'une connexion à l'autre. */
  id: string;
  name: string;
  passwordHash: string;
  tokenHash: string | null;
  hero: Character;
  /** Lieu, et position dans ce lieu. */
  place: Place;
  pos: Pos;
  autoJoin: boolean;
  party: string | null;
  /** Combat quitté pendant sa préparation : l'entrée automatique n'y ramène pas. */
  declined: string | null;
  /** Dernier état enregistré, pour n'écrire que les changements. */
  saved: string;
  saving: Promise<void> | null;
  fight: string | null;
  /** Avant cette heure, toucher un monstre ne lance rien. */
  safeUntil: number;
};
type Session = { profile: Profile; client: Client; inputs: MoveInput[]; credit: number; still: number };
/** Combat en cours contre un groupe de monstres. `invited` : en donjon, ceux qui étaient là au début, car le combat est à leur mesure. */
type Running = { fight: Fight; roamer: Roamer; place: Place; invited: Set<Profile> | null };

/** Secondes pendant lesquelles un joueur déconnecté garde sa place. */
const GRACE = 20;
const GRACE_IN_FIGHT = 120;
const BURST = 6;
const RESPAWN_MS = 30_000;
const SAFE_MS = 3000;
/** Dans une salle de quête, personne ne presse le joueur. */
const CALM = { prepSeconds: 600, turnSeconds: 600 };
const SAVE_EVERY_MS = 30_000;
const INVITE_MS = 60_000;
/** Un donjon vide est oublié au bout de ce délai. */
const FORGET_MS = 600_000;

export class WorldRoom extends Room {
  override maxClients = 50;
  override autoDispose = false;
  /** Dix envois par seconde suffisent : le navigateur lisse les mouvements. */
  override patchRate = 100;
  override maxMessagesPerSecond = 60;
  override state = new WorldState();
  private world!: World;
  private interiors!: Record<string, Interior>;
  private outside!: Place;
  private places = new Map<string, Place>();
  private content!: Content;
  private version: string | null = null;
  private store!: Store;
  private throttle = new Throttle();
  private profiles = new Map<string, Profile>();
  private parties = new Map<string, Set<Profile>>();
  /** Invitations en attente : « qui invite > invité », avec leur fin. */
  private invites = new Map<string, number>();
  private nextSave = 0;
  private closing = false;
  private sessions = new Map<string, Session>();
  private fights = new Map<string, Running>();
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
      if (!running || !info || running.place !== p.place || Math.hypot(info.x - p.pos.x, info.y - p.pos.y) > AURA) return this.tell(client, "refused", "too-far");
      if (running.invited && !running.invited.has(p)) return this.tell(client, "refused", "not-invited");
      this.join(id, running, p, client);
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
      if (equipSpells(s.profile.hero, raw, this.content)) this.tell(client, "hero", s.profile.hero);
    },
    berry: (client: Client) => {
      const s = this.sessions.get(client.sessionId);
      if (!s || s.profile.fight) return;
      eatBerry(s.profile.hero, this.content);
      this.tell(client, "hero", s.profile.hero);
    },
    use: (client: Client, id: unknown) => this.change(client, (h) => typeof id === "string" && useItem(h, id, this.content)),
    buy: (client: Client, id: unknown) => {
      const sellers = this.placeOf(client).world.npcs.filter((n) => typeof id === "string" && n.sells?.includes(id));
      if (sellers.length === 0) return;
      if (!sellers.some((n) => this.close(client, n, TALK_REACH + 0.5))) return this.tell(client, "refused", "too-far");
      this.change(client, (h) => buyItem(h, id as string, this.content));
    },
    heal: (client: Client) => {
      const { building } = this.placeOf(client);
      if (!this.at(client, "basin", "nest")) return;
      this.change(client, (h) => {
        // Se soigner ici une première fois débloque le centre.
        if (building!.kind === "care" && !building!.open && !h.centers.includes(building!.id)) h.centers.push(building!.id);
        healAtCenter(h, this.content);
        return true;
      });
    },
    travel: (client: Client, to: unknown) => {
      const p = this.sessions.get(client.sessionId)?.profile;
      if (!p || p.fight || p.place !== this.outside || !canTravel(p.hero, this.content)) return;
      const open = openCenters(this.world, p.hero.centers).map((b) => b.id);
      const capsules = this.world.buildings.filter((b) => b.kind === "capsule" && open.includes(b.center!));
      const here = nearestDoor(capsules, p.pos), there = capsules.find((b) => b.center === to);
      if (!here || !there || here === there) return;
      if (!this.close(client, doorOf(here), CARE_REACH)) return this.tell(client, "refused", "too-far");
      this.move(p, this.outside, this.near(this.world, doorOf(there)));
      this.change(client, (h) => { recordTravel(h, this.content); return true; });
    },
    spend: (client: Client, stat: unknown) => this.change(client, (h) => typeof stat === "string" && spendStat(h, stat, this.content)),
    learn: (client: Client, id: unknown) => this.change(client, (h) => typeof id === "string" && learnSpell(h, id, this.content)),
    setGem: (client: Client, id: unknown) => this.change(client, (h) => typeof id === "string" && setGem(h, id, this.content)),
    takeGem: (client: Client, slot: unknown) => this.change(client, (h) => typeof slot === "number" && takeGem(h, slot, this.content)),
    upgrade: (client: Client, id: unknown) => { if (this.at(client, "bench")) this.change(client, (h) => typeof id === "string" && upgradeGem(h, id, this.content)); },
    pray: (client: Client, id: unknown) => { if (this.at(client, "statue")) this.change(client, (h) => typeof id === "string" && chooseTalent(h, id, this.content)); },
    improve: (client: Client, id: unknown) => this.change(client, (h) => typeof id === "string" && improveSpell(h, id, this.content)),
    respec: (client: Client) => { if (this.at(client, "altar")) this.change(client, (h) => { resetPoints(h, this.content); return true; }); },
    quest: (client: Client, raw: unknown) => {
      const { id, action } = (raw ?? {}) as { id?: unknown; action?: unknown };
      const quest = this.content.quests.find((q) => q.id === id);
      const who = quest && this.placeOf(client).world.npcs.find((n) => n.id === (action === "accept" ? quest.giver : quest.to ?? quest.giver));
      if (!who) return;
      if (!this.close(client, who, TALK_REACH + 0.5)) return this.tell(client, "refused", "too-far");
      this.change(client, (h) => (action === "accept" ? acceptQuest : finishQuest)(h, quest.id, this.content));
    },
    enter: (client: Client, id: unknown) => {
      const p = this.sessions.get(client.sessionId)?.profile;
      const building = this.world.buildings.find((b) => b.id === id);
      const interior = this.interiors[building?.interior ?? ""];
      if (!p || !building || !interior || p.fight || p.place !== this.outside) return;
      if (!this.close(client, doorOf(building), TALK_REACH + 0.5)) return this.tell(client, "refused", "too-far");
      if (interior.needs && !p.hero.quests[interior.needs]) return;
      // Un membre du groupe est déjà à l'intérieur : on le rejoint, même s'il était entré avant de former le groupe.
      const mates = interior.private === "party" && p.party ? [...this.parties.get(p.party)!] : [];
      const placeId = mates.find((m) => m !== p && m.place.interior === interior)?.place.id ?? placeFor(interior, building, p.id, p.party);
      // Une bâtisse privée est refaite à chaque visite, selon l'avancement de la quête.
      if (interior.private === "player") this.forget(placeId);
      let place = this.places.get(placeId);
      if (!place) {
        place = new Place(interior.world, { id: placeId, interior, building, cleared: clearedRooms(p.hero, interior, building, this.content) });
        this.places.set(placeId, place);
        const info = new PlaceInfo();
        info.cleared = [...place.cleared].join();
        this.state.places.set(placeId, info);
        for (const r of place.roamers) this.showGroup(place, r);
      }
      this.move(p, place, this.near(place.world, place.world.spawn, 0.7));
    },
    exit: (client: Client) => {
      const p = this.sessions.get(client.sessionId)?.profile;
      if (p && !p.fight && p.place !== this.outside && this.at(client, "exit")) this.leavePlace(p);
    },
    invite: (client: Client, id: unknown) => {
      const me = this.sessions.get(client.sessionId)?.profile;
      const other = typeof id === "string" ? this.profiles.get(id) : undefined;
      const target = other && this.sessionOf(other);
      if (!me || !other || !target || other === me) return;
      if (other.party) return this.tell(client, "notice", `${other.name} est déjà dans un groupe.`);
      if ((me.party ? this.parties.get(me.party)!.size : 1) >= PARTY_MAX) return this.tell(client, "notice", "Ton groupe est complet.");
      const key = `${me.id}>${other.id}`;
      // Une seule invitation à la fois vers la même personne.
      if ((this.invites.get(key) ?? 0) > Date.now()) return this.tell(client, "notice", `${other.name} a déjà ton invitation.`);
      this.invites.set(key, Date.now() + INVITE_MS);
      this.tell(target.client, "invited", { from: me.id, name: me.name });
      this.tell(client, "notice", `Invitation envoyée à ${other.name}.`);
    },
    answer: (client: Client, raw: unknown) => {
      const me = this.sessions.get(client.sessionId)?.profile;
      const { from, accept } = (raw ?? {}) as { from?: unknown; accept?: unknown };
      const host = typeof from === "string" ? this.profiles.get(from) : undefined;
      if (!me || !host) return;
      const key = `${host.id}>${me.id}`;
      const valid = (this.invites.get(key) ?? 0) > Date.now();
      this.invites.delete(key);
      const hostClient = this.sessionOf(host)?.client;
      if (!accept) { if (valid && hostClient) this.tell(hostClient, "notice", `${me.name} a refusé ton invitation.`); return; }
      if (!valid || !hostClient || me.party) return this.tell(client, "notice", "Cette invitation n'est plus valable.");
      if (!host.party) { host.party = randomUUID().slice(0, 8); this.parties.set(host.party, new Set([host])); }
      const party = this.parties.get(host.party)!;
      if (party.size >= PARTY_MAX) return this.tell(client, "notice", "Ce groupe est complet.");
      party.add(me);
      me.party = host.party;
      this.showParty(party);
      for (const p of party) if (p !== me) this.notify(p, `${me.name} rejoint le groupe.`);
      this.tell(client, "notice", `Tu rejoins le groupe de ${host.name}.`);
    },
    leaveParty: (client: Client) => { const p = this.sessions.get(client.sessionId)?.profile; if (p) this.leaveParty(p); },
    autoJoin: (client: Client, on: unknown) => { const p = this.sessions.get(client.sessionId)?.profile; if (p) p.autoJoin = on === true; },
  };

  override onCreate(options: { world: World; interiors: Record<string, Interior>; content: Content; version: string | null; store: Store }) {
    this.store = options.store;
    this.version = options.version;
    this.world = options.world;
    this.content = options.content;
    this.interiors = options.interiors;
    this.outside = new Place(this.world);
    this.places.set("", this.outside);
    for (const r of this.outside.roamers) this.showGroup(this.outside, r);
    this.setSimulationInterval(() => this.tick(Date.now()), WORLD_TICK_MS);
  }

  override async onJoin(client: Client, options: JoinOptions) {
    if (this.version && options?.version !== this.version) throw new ServerError(426, OUTDATED);
    const { profile, token } = await this.identify(options);
    // Le navigateur est peut-être parti pendant la vérification.
    if (!this.clients.getById(client.sessionId)) return;
    // Un seul personnage à la fois : la nouvelle connexion remplace l'ancienne.
    for (const [id, s] of this.sessions) if (s.profile === profile) this.drop(id, true);
    this.sessions.set(client.sessionId, { profile, client, inputs: [], credit: BURST, still: 9 });
    const p = new Player();
    Object.assign(p, {
      id: profile.id, party: profile.party ?? "", name: profile.name, creature: profile.hero.creature, level: profile.hero.level,
      x: profile.pos.x, y: profile.pos.y, seq: 0, moving: false, online: true, fight: profile.fight ?? "",
      place: profile.place.id, title: profile.hero.title ?? "",
    });
    this.state.players.set(client.sessionId, p);
    this.tell(client, "welcome", { token, durable: this.store.durable, autoJoin: profile.autoJoin });
    this.tell(client, "hero", profile.hero);
    this.resume(profile, client);
  }

  /** Une erreur isolée ne doit pas arrêter le monde pour tous. */
  override onUncaughtException(error: Error, method: string) {
    // Un joueur qui ne revient pas à temps : onLeave s'en est déjà occupé.
    if (method === "onDrop") return;
    // Un refus d'entrée (mauvais mot de passe, nom pris) est normal : rien à signaler.
    if (error instanceof ServerError || error.cause instanceof ServerError) return;
    console.error(`Erreur dans ${method}`, error);
  }

  /** Arrêt du serveur : les combats sont annulés sans défaite, puis tout est enregistré. */
  override onBeforeShutdown() { this.closing = true; super.onBeforeShutdown(); }
  override async onDispose() { await this.saveAll(); }

  // ---------- Comptes ----------

  private async identify(o: JoinOptions): Promise<{ profile: Profile; token: string | null }> {
    if (o?.mode === "token") {
      if (typeof o.token !== "string" || o.token.length > 100) throw new ServerError(401, EXPIRED);
      const hash = hashToken(o.token);
      const known = [...this.profiles.values()].find((p) => p.tokenHash === hash);
      const account = known ? null : await this.ask(() => this.store.byToken(hash));
      if (!known && !account) throw new ServerError(401, EXPIRED);
      return { profile: known ?? this.remember(account!), token: null };
    }
    if (o?.mode !== "login" && o?.mode !== "create") throw new ServerError(400, "Recharge la page puis réessaie.");
    const name = cleanName(o.name);
    if (!validName(name)) throw new ServerError(400, `Choisis un nom de ${NAME.min} à ${NAME.max} lettres ou chiffres.`);
    const password = o.password;
    if (typeof password !== "string" || password.length < PASSWORD.min || password.length > PASSWORD.max) {
      throw new ServerError(400, `Choisis un mot de passe d'au moins ${PASSWORD.min} caractères.`);
    }
    const token = newToken();
    if (o.mode === "create") {
      if (typeof o.creature !== "string" || !Object.hasOwn(this.content.creatures, o.creature)) throw new ServerError(400, "Cette créature n'existe pas.");
      const id = randomUUID();
      const pos = this.near(this.world, this.world.spawn);
      const account: Account = {
        id, name, passwordHash: await hashPassword(password), tokenHash: hashToken(token), x: pos.x, y: pos.y, autoJoin: false,
        hero: createCharacter(this.content, { id, name, creature: o.creature }),
      };
      if (!(await this.ask(() => this.store.create(account)))) throw new ServerError(409, "Ce nom est déjà pris. Si c'est le tien, choisis « J'ai déjà un personnage ».");
      return { profile: this.remember(account), token };
    }
    const key = nameKey(name);
    if (this.throttle.blocked(key)) throw new ServerError(429, "Trop d'essais. Réessaie dans une minute.");
    const known = [...this.profiles.values()].find((p) => nameKey(p.name) === key);
    const account = known ? null : await this.ask(() => this.store.byName(name));
    const stored = known?.passwordHash ?? account?.passwordHash;
    if (!stored || !(await checkPassword(password, stored))) {
      this.throttle.fail(key);
      throw new ServerError(401, "Ce nom ou ce mot de passe n'est pas le bon.");
    }
    this.throttle.clear(key);
    const profile = known ?? this.remember(account!);
    profile.tokenHash = hashToken(token);
    void this.save(profile);
    return { profile, token };
  }

  private async ask<T>(question: () => Promise<T>): Promise<T> {
    try { return await question(); } catch (error) {
      console.error("Sauvegarde injoignable", error);
      throw new ServerError(503, "La sauvegarde ne répond pas. Réessaie dans un instant.");
    }
  }

  /** Met un compte en mémoire. Deux connexions simultanées partagent toujours le même profil. */
  private remember(a: Account): Profile {
    const existing = this.profiles.get(a.id);
    if (existing) return existing;
    const hero = a.hero;
    // Le jeu a pu changer depuis la dernière visite.
    repairCharacter(hero, this.content);
    const pos = isFree(this.world, a) ? { x: a.x, y: a.y } : this.near(this.world, this.world.spawn);
    const p: Profile = {
      id: a.id, name: a.name, passwordHash: a.passwordHash, tokenHash: a.tokenHash, hero, place: this.outside, pos, autoJoin: a.autoJoin, party: null, declined: null,
      saved: "", saving: null, fight: null, safeUntil: 0,
    };
    p.saved = JSON.stringify(this.account(p));
    this.profiles.set(p.id, p);
    return p;
  }
  private account(p: Profile): Account {
    // Un intérieur ne survit pas à l'arrêt du serveur : on garde la place devant sa porte.
    const { x, y } = this.doorstep(p);
    return { id: p.id, name: p.name, passwordHash: p.passwordHash, tokenHash: p.tokenHash, hero: p.hero, x, y, autoJoin: p.autoJoin };
  }

  /** Enregistre si quelque chose a changé. Les écritures d'un même joueur se suivent, jamais en parallèle. */
  private async save(p: Profile): Promise<void> {
    for (let busy = p.saving; busy; busy = p.saving) await busy;
    const account = structuredClone(this.account(p));
    const text = JSON.stringify(account);
    if (text === p.saved) return;
    p.saving = this.store.save(account)
      .then(() => { p.saved = text; }, (error) => { console.error(`Sauvegarde de ${p.id} à réessayer`, error); })
      .finally(() => { p.saving = null; });
    await p.saving;
  }
  private async saveAll() { await Promise.all([...this.profiles.values()].map((p) => this.save(p))); }

  // ---------- Groupes ----------

  private notify(p: Profile, message: string) { const c = this.sessionOf(p)?.client; if (c) this.tell(c, "notice", message); }
  private showParty(party: Set<Profile>) { for (const p of party) { const v = this.viewOf(p); if (v) v.party = p.party ?? ""; } }
  private leaveParty(p: Profile) {
    const party = p.party ? this.parties.get(p.party) : undefined;
    if (!party) return;
    party.delete(p);
    const id = p.party!;
    p.party = null;
    for (const other of party) this.notify(other, `${p.name} quitte le groupe.`);
    if (party.size < 2) { for (const other of party) other.party = null; this.parties.delete(id); }
    this.showParty(new Set([...party, p]));
  }
  /** Entrée automatique : seulement dans l'aura, pour un combat lancé ou rejoint par un membre du groupe. */
  private autoJoin(s: Session) {
    const p = s.profile;
    if (!p.autoJoin || !p.party || p.fight) return;
    const party = this.parties.get(p.party)!;
    for (const [id, info] of this.state.fights) {
      const running = this.fights.get(id)!;
      if (!info.open || id === p.declined || running.place !== p.place || (running.invited && !running.invited.has(p)) || Math.hypot(info.x - p.pos.x, info.y - p.pos.y) > AURA) continue;
      if (![...party].some((m) => m !== p && m.fight === id)) continue;
      this.join(id, running, p, s.client);
      if (p.fight) return;
      p.declined = id;
    }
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
    this.tell(client, "hero", s.profile.hero);
    this.resume(s.profile, client);
  }
  override onLeave(client: Client) {
    const s = this.sessions.get(client.sessionId);
    if (!s) return;
    this.drop(client.sessionId, false);
    if (this.closing) return;
    if (s.profile.fight) this.quit(s.profile);
    this.leaveParty(s.profile);
    void this.save(s.profile);
  }

  // ---------- Joueurs ----------

  private tell<T extends keyof ToClient>(client: Client, type: T, message: ToClient[T]) { client.send(type, message); }
  private sessionOf(p: Profile) { return [...this.sessions.values()].find((s) => s.profile === p); }
  private viewOf(p: Profile) { for (const [id, s] of this.sessions) if (s.profile === p) return this.state.players.get(id); return undefined; }


  /** Où se réveiller après une défaite : le centre débloqué le plus proche. */
  private refuge(p: Profile): Pos { return doorOf(nearestDoor(openCenters(this.world, p.hero.centers), this.doorstep(p))!); }
  /** Sa position dehors, ou devant la porte du bâtiment où il se trouve. */
  private doorstep(p: Profile): Pos { return p.place.building ? doorOf(p.place.building) : p.pos; }
  private placeOf(client: Client): Place { return this.sessions.get(client.sessionId)?.profile.place ?? this.outside; }
  /** Le joueur est-il à côté d'un bâtiment ou d'un meuble de cette sorte ? Sinon, il est prévenu. */
  private at(client: Client, ...kinds: BuildingKind[]): boolean {
    const p = this.sessions.get(client.sessionId)?.profile;
    const target = p && nearestDoor(p.place.world.buildings.filter((b) => kinds.includes(b.kind)), p.pos);
    if (!target) return false;
    if (this.close(client, doorOf(target), CARE_REACH)) return true;
    this.tell(client, "refused", "too-far");
    return false;
  }
  /** Change de lieu ou de position d'un coup, sans que les pas déjà envoyés comptent. */
  private move(p: Profile, place: Place, pos: Pos) {
    p.place = place;
    p.pos = pos;
    p.safeUntil = Math.max(p.safeUntil, Date.now() + SAFE_MS);
    const s = this.sessionOf(p), view = this.viewOf(p);
    if (s) s.inputs.length = 0;
    if (view) Object.assign(view, { place: place.id, x: pos.x, y: pos.y, moving: false });
  }
  private leavePlace(p: Profile) { this.move(p, this.outside, this.near(this.world, this.doorstep(p))); void this.save(p); }
  /** Supprime un intérieur privé où il n'y a plus personne. */
  private forget(id: string) {
    const place = this.places.get(id);
    if (!place || [...this.sessions.values()].some((s) => s.profile.place === place) || [...this.fights.values()].some((f) => f.place === place)) return;
    for (const p of this.profiles.values()) if (p.place === place) { p.pos = this.near(this.world, this.doorstep(p)); p.place = this.outside; }
    for (const r of place.roamers) this.state.groups.delete(place.key(r));
    this.places.delete(id);
    this.state.places.delete(id);
  }
  /** Le joueur est-il assez près de ce point ? */
  private close(client: Client, at: Pos, reach: number) {
    const p = this.sessions.get(client.sessionId)?.profile;
    return p !== undefined && Math.hypot(at.x - p.pos.x, at.y - p.pos.y) <= reach;
  }
  /** Modifie le personnage hors combat, puis prévient son joueur. */
  private change(client: Client, action: (h: Character) => boolean) {
    const p = this.sessions.get(client.sessionId)?.profile;
    if (!p || p.fight || !action(p.hero)) return;
    const view = this.viewOf(p);
    if (view) Object.assign(view, { level: p.hero.level, title: p.hero.title ?? "" });
    this.tell(client, "hero", p.hero);
    void this.save(p);
  }
  /** Une place libre autour d'un point, pour ne pas empiler les joueurs. */
  private near(world: World, at: Pos, spread = 2): Pos {
    for (let i = 0; i < 30; i++) {
      const p = { x: at.x + (randomInt(-10, 11) / 10) * spread, y: at.y + (randomInt(0, 11) / 10) * spread };
      if (isFree(world, p)) return p;
    }
    return { ...at };
  }

  private drop(id: string, disconnect: boolean) {
    this.sessions.delete(id);
    this.state.players.delete(id);
    if (disconnect) this.clients.getById(id)?.leave(4001);
  }

  // ---------- Combats ----------

  private showGroup(place: Place, r: Roamer) {
    const g = new Group();
    Object.assign(g, { encounter: r.encounter, x: r.x, y: r.y, place: place.id });
    this.state.groups.set(place.key(r), g);
  }

  private open(place: Place, r: Roamer, p: Profile, client: Client) {
    const id = randomUUID().slice(0, 8);
    const { interior } = place;
    const pace = interior?.calm ? CALM : this.content.rules;
    const invited = interior?.scale ? new Set([...this.sessions.values()].map((s) => s.profile).filter((x) => x.place === place)) : null;
    const running: Running = { fight: new Fight(this.content, r.encounter, randomInt(2 ** 32), Date.now(), pace, invited?.size), roamer: r, place, invited };
    this.fights.set(id, running);
    place.away.set(r.id, Infinity);
    this.state.groups.delete(place.key(r));
    const info = new FightInfo();
    Object.assign(info, { encounter: r.encounter, x: r.x, y: r.y, open: true, seconds: pace.prepSeconds, players: 0, place: place.id });
    this.state.fights.set(id, info);
    this.join(id, running, p, client);
  }

  private join(id: string, running: Running, p: Profile, client: Client) {
    const result = running.fight.join(p.hero);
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
      if (ended) this.tell(s.client, "hero", s.profile.hero);
    }
    if (!ended) return;
    for (const p of this.profiles.values()) if (p.fight === id) { this.release(p); void this.save(p); }
    this.finish(id, running, fight.state.winner === "players");
  }

  private update(running: Running, p: Profile, events: CombatEvent[], fresh: boolean, outcome?: FightOutcome): FightUpdate {
    const { arena, rng: _, ...rest } = running.fight.state;
    const state: SharedState = { ...rest, arena: arena.id };
    return { fresh, tutorial: running.place.interior?.calm === true, you: p.id, state, events, remainingMs: Math.max(0, running.fight.deadline - Date.now()), ...(outcome ? { outcome } : {}) };
  }

  /** Applique le résultat aux personnages : une seule fois, au moment où le combat finit. */
  private settle(running: Running, animation: number): Map<string, FightOutcome> {
    const out = new Map<string, FightOutcome>();
    for (const o of combatOutcomes(running.fight.state, this.content)) {
      const p = [...this.profiles.values()].find((x) => x.id === o.id && x.fight && this.fights.get(x.fight) === running);
      if (!p) continue;
      if (o.won && running.place.building) clearRoom(p.hero, running.place.building.id, running.fight.encounter, this.content);
      const had = questLoot(p.hero, this.content);
      if (o.won) recordWin(p.hero, running.fight.encounter, this.content);
      const gem = o.won ? winGem(p.hero, running.fight.encounter, this.content, nextRandom(this.dice)) : null;
      const loot = questLoot(p.hero, this.content).filter((x) => !had.includes(x));
      if (gem) loot.push(this.content.gems[gem]!.name);
      if (o.won) for (const ore of gatherOres(p.hero, running.fight.encounter, this.content)) loot.push(this.content.ores[ore]!.name);
      out.set(o.id, { ...this.reward(p, o, animation), loot });
    }
    return out;
  }
  private reward(p: Profile, o: { won: boolean; hp: number; xp: number; coins: number; berry: boolean; id: string }, animation: number): FightOutcome {
    const h = p.hero;
    const before = h.level;
    applyOutcome(h, o, this.content);
    // Perdu : réveil à l'entrée du donjon, sinon au centre de soin.
    if (!o.won) { if (p.place.interior?.stay) this.move(p, p.place, this.near(p.place.world, p.place.world.spawn, 0.7)); else this.move(p, this.outside, this.near(this.world, this.refuge(p))); }
    p.safeUntil = Date.now() + animation + SAFE_MS;
    return { won: o.won, xp: o.xp, coins: o.coins, hp: h.hp, berry: o.berry, loot: [], level: h.level, levelUp: h.level > before };
  }

  private release(p: Profile) {
    p.fight = null;
    const view = this.viewOf(p);
    if (view) Object.assign(view, { fight: "", level: p.hero.level, place: p.place.id, x: p.pos.x, y: p.pos.y });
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
      p.declined = id;
      p.safeUntil = Date.now() + SAFE_MS;
      this.release(p);
      if (client) this.tell(client, "fightLeft", null);
    } else {
      const outcome = this.reward(p, { id: p.id, won: false, hp: characterStats(p.hero, this.content).maxHp, xp: 0, coins: 0, berry: false }, 0);
      if (client) {
        this.tell(client, "fight", this.update(running, p, [], false, outcome));
        this.tell(client, "hero", p.hero);
      }
      this.release(p);
    }
    this.publish(id, running, result.events);
  }

  private resume(p: Profile, client: Client) {
    const running = p.fight ? this.fights.get(p.fight) : undefined;
    if (running) this.tell(client, "fight", this.update(running, p, [], true));
  }

  private finish(id: string, running: Running, won: boolean) {
    this.fights.delete(id);
    this.state.fights.delete(id);
    const { roamer: r, place } = running;
    Object.assign(r, { x: r.home.x, y: r.home.y, target: null, waitMs: 0 });
    if (won && place.interior) {
      place.clear(r.id);
      const info = this.state.places.get(place.id);
      if (info) info.cleared = [...place.cleared].join();
    } else place.away.set(r.id, won ? Date.now() + RESPAWN_MS : 0);
  }

  // ---------- Boucle ----------

  private tick(now: number) {
    for (const [id, s] of this.sessions) { this.movePlayer(id, s, now); this.autoJoin(s); }
    if (now >= this.nextSave) { this.nextSave = now + SAVE_EVERY_MS; void this.saveAll(); }
    for (const [id, running] of this.fights) {
      const online = (unit: string) => [...this.sessions].some(([sid, s]) => s.profile.id === unit && this.state.players.get(sid)?.online);
      const events = running.fight.update(now, online);
      if (events) this.publish(id, running, events);
      const info = this.state.fights.get(id);
      if (info?.open) info.seconds = Math.max(0, Math.ceil((running.fight.deadline - now) / 1000));
    }
    for (const place of [...this.places.values()]) this.tickPlace(place, now);
  }

  private tickPlace(place: Place, now: number) {
    if (place.interior?.private) {
      const empty = ![...this.sessions.values()].some((s) => s.profile.place === place);
      place.emptySince = empty ? place.emptySince || now : 0;
      if (empty && now - place.emptySince > FORGET_MS) return this.forget(place.id);
    }
    for (const r of place.roamers) {
      const back = place.away.get(r.id);
      if (back !== undefined) {
        if (now < back) continue;
        place.away.delete(r.id);
        this.showGroup(place, r);
      }
      if (place.interior) continue;
      roam(place.world, r, this.dice);
      const g = this.state.groups.get(place.key(r))!;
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
      const next = walk(profile.place.world, profile.pos, input, WALK_SPEED);
      moved ||= next.x !== profile.pos.x || next.y !== profile.pos.y;
      profile.pos = next;
    }
    p.x = profile.pos.x;
    p.y = profile.pos.y;
    s.still = moved ? 0 : s.still + 1;
    p.moving = s.still < 3;
    // Seul un joueur qui avance vers les monstres lance un combat.
    if (!moved || now < profile.safeUntil) return;
    const { place } = profile;
    const touched = place.roamers.find((r) => !place.away.has(r.id) && Math.hypot(r.x - profile.pos.x, r.y - profile.pos.y) < CONTACT);
    if (touched) this.open(place, touched, profile, s.client);
  }
}
