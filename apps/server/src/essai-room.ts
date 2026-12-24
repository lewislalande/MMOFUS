import { randomInt } from "node:crypto";
import { Room, ServerError } from "@colyseus/core";
import type { Client } from "@colyseus/core";
import { actNow, alive, botTurn, CHOOSE_MS, cleanSteps, current, ESSAI_MAX, FIGHTS, HEROES, passTurn, playRound, smart, spent, start, TURN_MS } from "@mmo/game-core/essai";
import type { Beat, Fight, Lobby, Mode, Step } from "@mmo/game-core/essai";
import { cleanName, validName } from "@mmo/protocol";

/** Marge pour les animations et le réseau : la page envoie son tour elle-même à la fin de son chrono. */
const SLACK_MS = 6000;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
type Member = { name: string; hero: string; client: Client; online: boolean; unit: string | null };

/** Salon d'essai du combat rapide : sans compte, sans sauvegarde, à part du vrai monde. Le serveur joue les tours. */
export class EssaiRoom extends Room {
  override maxClients = ESSAI_MAX;
  override maxMessagesPerSecond = 30;
  private members = new Map<string, Member>();
  private fightId = "groupe";
  private mode: Mode = "turns";
  private fight: Fight | null = null;
  private orders = new Map<string, Step[]>();
  private timer: { clear(): void } | null = null;

  override messages = {
    hero: (client: Client, hero: unknown) => {
      const m = this.members.get(client.sessionId);
      if (!m || this.playing || typeof hero !== "string" || !Object.hasOwn(HEROES, hero)) return;
      m.hero = hero;
      this.tellLobby();
    },
    fight: (_: Client, id: unknown) => {
      if (this.playing || !FIGHTS.some((f) => f.id === id)) return;
      this.fightId = id as string;
      this.tellLobby();
    },
    mode: (_: Client, mode: unknown) => {
      if (this.playing || (mode !== "turns" && mode !== "together")) return;
      this.mode = mode;
      this.tellLobby();
    },
    start: () => { if (!this.playing) this.begin(); },
    turn: (client: Client, raw: { round: number; steps: unknown }) => {
      const unit = this.members.get(client.sessionId)?.unit;
      // Un tour arrivé trop tard concerne un tour déjà joué.
      if (!this.playing || this.mode !== "together" || !unit || raw?.round !== this.fight!.round || this.orders.has(unit)) return;
      this.orders.set(unit, cleanSteps(raw.steps));
      this.broadcast("chosen", [...this.orders.keys()]);
      this.check();
    },
    /** Chacun son tour : une action jouée tout de suite. */
    act: (client: Client, raw: unknown) => {
      const [step] = cleanSteps([raw]), f = this.fight;
      if (!step || !this.mine(client)) return;
      const beat = actNow(f!, current(f!).id, step);
      if (!beat) return;
      const done = f!.over !== null || spent(current(f!));
      this.show(done && !f!.over ? [beat, passTurn(f!)] : [beat]);
    },
    end: (client: Client, round: unknown) => { if (this.mine(client) && round === this.fight!.round) this.show([passTurn(this.fight!)]); },
  };
  private mine(client: Client) { return this.playing && this.mode === "turns" && this.members.get(client.sessionId)?.unit === current(this.fight!).id; }
  /** Envoie ce qui vient de se jouer, puis fait jouer l'ordinateur à la place des absents. */
  private show(beats: Beat[]) {
    const f = this.fight!;
    while (!f.over && !this.driver(current(f).id) && [...this.members.values()].some((m) => m.online)) beats.push(...botTurn(f));
    if (beats.length) this.broadcast("beats", beats);
    this.timer?.clear();
    if (f.over) return this.finish();
    this.timer = this.clock.setTimeout(() => this.show([passTurn(f)]), TURN_MS + SLACK_MS);
  }
  private finish() {
    this.timer?.clear();
    for (const m of this.members.values()) m.unit = null;
    this.tellLobby();
  }

  private get playing() { return this.fight !== null && this.fight.over === null; }

  override onCreate() { this.roomId = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(""); }
  override onJoin(client: Client, options: { name?: unknown; hero?: unknown }) {
    const name = cleanName(options?.name);
    if (!validName(name)) throw new ServerError(400, "Choisis un nom de 2 à 16 lettres ou chiffres.");
    const hero = typeof options.hero === "string" && Object.hasOwn(HEROES, options.hero) ? options.hero : "cendrel";
    this.members.set(client.sessionId, { name, hero, client, online: true, unit: null });
    this.tellLobby();
  }
  override async onDrop(client: Client) {
    const m = this.members.get(client.sessionId);
    if (!m) return;
    m.online = false;
    this.tellLobby();
    this.check();
    await this.allowReconnection(client, 30);
  }
  override onReconnect(client: Client) {
    const m = this.members.get(client.sessionId);
    if (!m) return;
    m.client = client;
    m.online = true;
    this.tellLobby();
    if (this.playing) client.send("started", this.started());
  }
  override onLeave(client: Client) {
    this.members.delete(client.sessionId);
    this.tellLobby();
    this.check();
  }
  override onUncaughtException(error: Error, method: string) { if (method !== "onDrop" && !(error.cause instanceof ServerError)) console.error(`Essai, erreur dans ${method}`, error); }

  private tellLobby() {
    const lobby: Lobby = { code: this.roomId, fight: this.fightId, mode: this.mode, playing: this.playing, players: [...this.members].map(([id, m]) => ({ id, name: m.name, hero: m.hero, online: m.online })) };
    this.broadcast("lobby", lobby);
  }
  private started() {
    return { fight: { ...this.fight!, rng: 0 }, fightId: this.fightId, mode: this.mode, units: Object.fromEntries([...this.members].flatMap(([id, m]) => (m.unit ? [[id, m.unit]] : []))) };
  }
  private begin() {
    const team = [...this.members.values()];
    this.fight = start(this.fightId, team.map((m) => m.hero), randomInt(2 ** 32), team.map((m) => m.name));
    team.forEach((m, i) => { m.unit = `h${i}`; });
    this.tellLobby();
    this.broadcast("started", this.started());
    if (this.mode === "turns") this.show([]); else this.next();
  }
  private next() {
    this.orders.clear();
    this.timer?.clear();
    this.timer = this.clock.setTimeout(() => this.play(), CHOOSE_MS + SLACK_MS);
    this.check();
  }
  /** Celui qui joue vraiment cette créature en ce moment. */
  private driver(unit: string) { return [...this.members.values()].find((m) => m.unit === unit && m.online); }
  /** Tout le monde a choisi : le tour part sans attendre la fin du temps. */
  private check() {
    if (this.playing && this.mode === "turns") { if (!this.driver(current(this.fight!).id)) this.show([]); return; }
    if (!this.playing || ![...this.members.values()].some((m) => m.unit && m.online)) return;
    if (alive(this.fight!, "heroes").every((u) => this.orders.has(u.id) || !this.driver(u.id))) {
      // Sans joueur debout, les robots restants avancent au rythme des animations.
      const watched = alive(this.fight!, "heroes").some((u) => this.driver(u.id));
      this.timer?.clear();
      if (watched) this.play(); else this.timer = this.clock.setTimeout(() => this.play(), 2200);
    }
  }
  private play() {
    if (!this.playing) return;
    const f = this.fight!;
    // Un joueur parti ou coupé est remplacé par l'ordinateur.
    const orders = alive(f, "heroes").map((u) => ({ id: u.id, steps: this.orders.get(u.id) ?? (this.driver(u.id) ? [] : smart(f, u.id)) }));
    this.broadcast("played", playRound(f, orders));
    this.timer?.clear();
    if (this.playing) return this.next();
    this.finish();
  }
}
