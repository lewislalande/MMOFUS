import { playMonsters } from "./ai.ts";
import { act, choosePlacement, createCombat, currentUnit, findUnit, isActive, joinCombat, leaveCombat, setReady, startCombat } from "./combat.ts";
import type { Action, Character, CombatEvent, CombatState, Content, Pos, Result } from "./types.ts";

export type FightCommand =
  | { type: "place"; pos: Pos }
  | { type: "ready" }
  | { type: "act"; action: Action }
  | { type: "leave" };

/** Durée approximative de l'animation, pour ne pas la décompter du temps de réflexion. */
export function animationMs(events: CombatEvent[]): number {
  return events.reduce((ms, e) => ms + (
    e.type === "moved" ? 140 * e.path.length + 140 : e.type === "cast" || e.type === "struck" ? 700 : e.type === "damaged" ? 290
      : e.type === "pushed" || e.type === "turnStarted" ? 220 : e.type === "healed" || e.type === "shielded" || e.type === "knockedOut" || e.type === "stone" ? 330 : 0), 0);
}

/** Vérifie une commande venue du réseau. Renvoie null si sa forme est mauvaise. */
export function cleanCommand(raw: unknown): FightCommand | null {
  const c = raw as { type?: unknown; pos?: unknown; action?: { type?: unknown; to?: unknown; target?: unknown; spell?: unknown } } | null;
  const pos = (p: unknown): Pos | null => {
    const { x, y } = (p ?? {}) as Pos;
    return Number.isInteger(x) && Number.isInteger(y) ? { x, y } : null;
  };
  if (c?.type === "ready" || c?.type === "leave") return { type: c.type };
  if (c?.type === "place") { const p = pos(c.pos); return p && { type: "place", pos: p }; }
  if (c?.type !== "act" || !c.action) return null;
  const a = c.action;
  if (a.type === "endTurn") return { type: "act", action: { type: "endTurn" } };
  if (a.type === "move") { const to = pos(a.to); return to && { type: "act", action: { type: "move", to } }; }
  if (a.type === "cast") { const target = pos(a.target); return target && typeof a.spell === "string" ? { type: "act", action: { type: "cast", spell: a.spell, target } } : null; }
  return null;
}

/**
 * Un combat complet avec ses délais : préparation, tours limités, monstres joués automatiquement.
 * Le serveur et l'entraînement solo utilisent la même classe. L'heure est toujours fournie de l'extérieur.
 */
export class Fight {
  readonly encounter: string;
  readonly state: CombatState;
  deadline: number;
  private content: Content;
  private turnMs: number;

  constructor(content: Content, encounter: string, seed: number, now: number, pace: { prepSeconds: number; turnSeconds: number } = content.rules, players = 1) {
    const e = content.encounters[encounter];
    if (!e) throw new Error(`Rencontre inconnue : ${encounter}`);
    this.content = content;
    this.turnMs = pace.turnSeconds * 1000;
    this.encounter = encounter;
    // En donjon : un monstre de plus par joueur, à partir du cinquième.
    const more = e.extra ? Array.from({ length: Math.max(0, players - e.monsters.length) }, (_, i) => e.extra![i % e.extra!.length]!) : [];
    this.state = createCombat(content, { arena: e.arena, monsters: [...e.monsters, ...more].slice(0, content.rules.maxMonsters), level: e.level, seed, players });
    this.deadline = now + pace.prepSeconds * 1000;
  }

  join(character: Character): Result { return joinCombat(this.state, this.content, character); }

  command(unitId: string, c: FightCommand, now: number): Result {
    const s = this.state;
    const result = c.type === "place" ? choosePlacement(s, unitId, c.pos)
      : c.type === "ready" ? setReady(s, this.content, unitId, true)
        : c.type === "leave" ? leaveCombat(s, this.content, unitId)
          : act(s, this.content, unitId, c.action);
    return result.ok ? { ok: true, events: this.follow(result.events, now) } : result;
  }

  /** À appeler régulièrement. Renvoie les événements si un délai est passé, sinon null. */
  update(now: number, isOnline: (unitId: string) => boolean = () => true): CombatEvent[] | null {
    const s = this.state;
    if (s.phase === "ended") return null;
    const current = currentUnit(s);
    const absent = current !== undefined && !isOnline(current.id);
    // Le tour d'un absent passe vite, mais lui laisse le temps d'un rechargement de page.
    const limit = absent ? this.deadline - (this.turnMs - 5000) : this.deadline;
    if (now < limit) return null;
    const result = s.phase === "preparation" ? startCombat(s, this.content) : act(s, this.content, current!.id, { type: "endTurn" });
    return result.ok ? this.follow(result.events, now) : null;
  }

  get players() { return this.state.units.filter((u) => u.side === "players" && !u.left); }
  isFighting(unitId: string) { const u = findUnit(this.state, unitId); return u !== undefined && isActive(u); }

  private follow(events: CombatEvent[], now: number): CombatEvent[] {
    const all = [...events, ...playMonsters(this.state, this.content)];
    if (all.some((e) => e.type === "turnStarted")) this.deadline = now + animationMs(all) + this.turnMs;
    return all;
  }
}
