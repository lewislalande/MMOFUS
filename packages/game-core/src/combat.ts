import { DIRECTIONS, distance, hasLineOfSight, isWalkable, posKey, reachable, samePos, terrain } from "./grid.ts";
import { characterStats } from "./character.ts";
import { nextRandom, randomInt } from "./rng.ts";
import type {
  Action, Character, Combo, CombatEvent, CombatState, Content, Effect, Pos, Refusal, Result, Side, Spell, TalentEffect, Unit,
} from "./types.ts";

const refuse = (reason: Refusal): Result => ({ ok: false, reason });
const accept = (events: CombatEvent[]): Result => ({ ok: true, events });

export const isActive = (u: Unit) => u.hp > 0 && !u.left;
export const activeUnits = (s: CombatState) => s.units.filter(isActive);
export const findUnit = (s: CombatState, id: string) => s.units.find((u) => u.id === id);
export const unitAt = (s: CombatState, p: Pos) => activeUnits(s).find((u) => samePos(u.pos, p));
export const currentUnit = (s: CombatState): Unit | undefined =>
  s.phase === "active" ? findUnit(s, s.order[s.turnIndex]!) : undefined;

/** L'effet du talent de ce combattant, s'il est de cette sorte. */
function talentOf<T extends TalentEffect["type"]>(content: Content, unit: Unit, type: T) {
  const effect = unit.talent ? content.talents[unit.talent]?.effect : undefined;
  return effect?.type === type ? effect as Extract<TalentEffect, { type: T }> : undefined;
}

// ---------- Préparation ----------

export function createCombat(content: Content, setup: { arena: string; monsters: string[]; seed: number; level?: number; players?: number }): CombatState {
  const arena = content.arenas[setup.arena];
  if (!arena) throw new Error(`Arène inconnue : ${setup.arena}`);
  if (setup.monsters.length < 1 || setup.monsters.length > content.rules.maxMonsters) {
    throw new Error(`Nombre de monstres invalide : ${setup.monsters.length}`);
  }
  const { rules } = content;
  const level = setup.level ?? 1;
  const state: CombatState = {
    level, arena, phase: "preparation", units: [], stones: [], marks: [], order: [], turnIndex: 0, round: 0, rng: setup.seed >>> 0, winner: null,
  };
  const starts = [...arena.monsterStarts];
  setup.monsters.forEach((id, i) => {
    const m = content.monsters[id];
    if (!m) throw new Error(`Monstre inconnu : ${id}`);
    const more = m.perPlayer ? m.perPlayer.hp * (Math.min(setup.players ?? 1, m.perPlayer.upTo) - 1) : 0;
    const hp = Math.round((m.hp + more) * (1 + rules.monsterHpPerLevel * (level - 1)));
    const mp = m.mp ?? rules.mp, ap = m.ap ?? rules.ap;
    const [pos] = starts.splice(randomInt(state, 0, starts.length - 1), 1);
    state.units.push({
      ...newUnit(`m${i + 1}`, m.name, "monsters", pos!, content),
      monsterId: id, element: m.element, hp, maxHp: hp, ap, maxAp: ap, mp, maxMp: mp, shell: m.shell ?? 0, initiative: m.initiative,
      power: m.power + rules.monsterPowerPerLevel * (level - 1), resistances: m.resistances, spells: [...m.spells], ready: true,
    });
  });
  return state;
}

function newUnit(id: string, name: string, side: Side, pos: Pos, content: Content): Unit {
  return {
    id, name, side, pos: { ...pos }, element: "", hp: 0, maxHp: 0, ap: content.rules.ap, maxAp: content.rules.ap, mp: content.rules.mp, maxMp: content.rules.mp,
    initiative: 0, power: 0, resistances: {}, spells: [], ranks: {}, ready: false, left: false, turns: 0, casts: {},
    burnTurns: 0, soakTurns: 0, slowTurns: 0, slowed: 0, hasted: 0, shield: 0, talent: null, shell: 0, cracked: 0,
  };
}

export function joinCombat(s: CombatState, content: Content, character: Character): Result {
  if (s.phase !== "preparation") return refuse("wrong-phase");
  const present = s.units.filter((u) => u.side === "players" && !u.left);
  if (present.some((u) => u.id === character.id)) return refuse("already-joined");
  if (findUnit(s, character.id)?.side === "monsters") return refuse("already-joined");
  if (present.length >= content.rules.maxPlayers) return refuse("combat-full");
  if (character.hp <= 0) return refuse("knocked-out");
  if (!validSpells(character.spells, content)) return refuse("invalid-spells");
  const start = s.arena.playerStarts.find((p) => !unitAt(s, p));
  if (!start) return refuse("combat-full");
  const stats = characterStats(character, content);
  s.units = s.units.filter((u) => u.id !== character.id);
  s.units.push({
    ...newUnit(character.id, character.name, "players", start, content),
    ...stats, creature: character.creature, hp: Math.min(character.hp, stats.maxHp), spells: [...character.spells], ranks: { ...character.ranks }, talent: character.talent,
  });
  return accept([{ type: "joined", unit: character.id }]);
}

export const validSpells = (spells: string[], content: Content) =>
  spells.length >= 1 && spells.length <= content.rules.equippedSpells &&
  new Set(spells).size === spells.length && spells.every((id) => Object.hasOwn(content.spells, id));

export function choosePlacement(s: CombatState, unitId: string, pos: Pos): Result {
  if (s.phase !== "preparation") return refuse("wrong-phase");
  const unit = findUnit(s, unitId);
  if (!unit || unit.side !== "players" || unit.left) return refuse("unknown-unit");
  if (!s.arena.playerStarts.some((p) => samePos(p, pos))) return refuse("invalid-start");
  const occupant = unitAt(s, pos);
  if (occupant && occupant !== unit) return refuse("invalid-start");
  unit.pos = { x: pos.x, y: pos.y };
  return accept([]);
}

/** Le combat démarre dès que tous les joueurs présents sont prêts. */
export function setReady(s: CombatState, content: Content, unitId: string, ready: boolean): Result {
  if (s.phase !== "preparation") return refuse("wrong-phase");
  const unit = findUnit(s, unitId);
  if (!unit || unit.side !== "players" || unit.left) return refuse("unknown-unit");
  unit.ready = ready;
  return activeUnits(s).every((u) => u.ready) ? startCombat(s, content) : accept([]);
}

/** Appelé par le serveur à la fin du délai de préparation. */
export function startCombat(s: CombatState, content: Content): Result {
  if (s.phase !== "preparation") return refuse("wrong-phase");
  if (!activeUnits(s).some((u) => u.side === "players")) return refuse("no-target");
  s.phase = "active";
  s.round = 1;
  s.order = activeUnits(s)
    .map((u) => ({ id: u.id, initiative: u.initiative, tie: nextRandom(s) }))
    .sort((a, b) => b.initiative - a.initiative || a.tie - b.tie)
    .map((u) => u.id);
  s.turnIndex = 0;
  const events: CombatEvent[] = [{ type: "started", order: [...s.order] }];
  for (const unit of activeUnits(s)) {
    unit.shield = talentOf(content, unit, "startShield")?.amount ?? 0;
    if (unit.shield > 0) events.push({ type: "shielded", unit: unit.id, amount: unit.shield });
  }
  beginTurn(s, content, events);
  return accept(events);
}

// ---------- Tours ----------

/** Commence le tour courant, en passant les combattants K.-O. ou partis. */
function beginTurn(s: CombatState, content: Content, events: CombatEvent[]) {
  while (s.phase === "active") {
    for (const p of s.stones) if (p.until <= s.round) events.push({ type: "stoneGone", pos: { x: p.x, y: p.y } });
    s.stones = s.stones.filter((p) => p.until > s.round);
    const unit = currentUnit(s)!;
    if (isActive(unit)) {
      unit.turns++;
      unit.ap = unit.maxAp;
      unit.mp = Math.max(0, unit.maxMp + unit.hasted - unit.slowed);
      unit.slowed = unit.hasted = 0;
      unit.soakTurns = Math.max(0, unit.soakTurns - 1);
      unit.slowTurns = Math.max(0, unit.slowTurns - 1);
      // Un bouclier dure jusqu'au tour suivant ; celui du début de combat protège aussi pendant le premier.
      if (unit.turns > 1) unit.shield = 0;
      events.push({ type: "turnStarted", unit: unit.id, round: s.round });
      const start = unit.turns === 1 ? talentOf(content, unit, "firstMp") : undefined;
      if (start) { unit.mp += start.mp; events.push({ type: "status", unit: unit.id, status: "haste" }); }
      heal(unit, talentOf(content, unit, "regen")?.hp ?? 0, events);
      if (unit.burnTurns > 0) {
        unit.burnTurns--;
        hurt(unit, content.rules.burnDamage, "burn", events);
        checkEnd(s, events);
      }
      for (const mark of s.marks.filter((m) => m.unit === unit.id && isActive(unit))) {
        s.marks = s.marks.filter((m) => m !== mark);
        events.push({ type: "struck", unit: unit.id, spell: mark.spell, cells: mark.cells });
        strike(s, content, unit, content.spells[mark.spell]!, mark.cells, events);
        checkEnd(s, events);
      }
      if (s.phase !== "active" || isActive(unit)) return;
    }
    advance(s);
  }
}

function advance(s: CombatState) {
  // La coquille brisée se referme à la fin du tour suivant.
  const unit = currentUnit(s);
  if (unit && unit.cracked > 0 && unit.turns >= unit.cracked) unit.cracked = 0;
  s.turnIndex++;
  if (s.turnIndex >= s.order.length) {
    s.turnIndex = 0;
    s.round++;
  }
}

/** Seule entrée pour jouer, pour les joueurs comme pour les monstres. */
export function act(s: CombatState, content: Content, unitId: string, action: Action): Result {
  if (s.phase !== "active") return refuse("wrong-phase");
  const unit = currentUnit(s)!;
  if (unit.id !== unitId) return refuse("not-your-turn");
  const events: CombatEvent[] = [];
  if (action.type === "move") {
    const path = pathTo(s, unit, action.to);
    if (!path || path.length === 0) return refuse("unreachable");
    if (path.length > unit.mp) return refuse("not-enough-mp");
    unit.mp -= path.length;
    unit.pos = { ...path.at(-1)! };
    events.push({ type: "moved", unit: unit.id, path });
    return accept(events);
  }
  if (action.type === "cast") {
    const reason = castRefusal(s, content, unit, action.spell, action.target);
    if (reason) return refuse(reason);
    resolveCast(s, content, unit, content.spells[action.spell]!, action.target, events);
    checkEnd(s, events);
    if (isActive(unit)) return accept(events);
  }
  if (s.phase === "active") {
    advance(s);
    beginTurn(s, content, events);
  }
  return accept(events);
}

function pathTo(s: CombatState, unit: Unit, to: Pos) {
  const others = activeUnits(s).filter((u) => u !== unit).map((u) => u.pos);
  const ground = terrain(s), key = posKey(to);
  // Le trajet entier ne sert qu'à distinguer « trop loin » de « inaccessible ».
  return reachable(ground, unit.pos, others, unit.mp).get(key) ?? reachable(ground, unit.pos, others).get(key);
}

/** Abandon, ou joueur absent trop longtemps. Les alliés continuent. */
export function leaveCombat(s: CombatState, content: Content, unitId: string): Result {
  if (s.phase === "ended") return refuse("wrong-phase");
  const unit = findUnit(s, unitId);
  if (!unit || unit.left || unit.side !== "players") return refuse("unknown-unit");
  const wasPlaying = currentUnit(s) === unit;
  unit.left = true;
  const events: CombatEvent[] = [{ type: "left", unit: unit.id }];
  checkEnd(s, events);
  if (s.phase === "preparation" && activeUnits(s).every((u) => u.ready)) {
    const started = startCombat(s, content);
    if (started.ok) events.push(...started.events);
  } else if (wasPlaying && s.phase === "active") {
    advance(s);
    beginTurn(s, content, events);
  }
  return accept(events);
}

/** Sans aucun joueur debout, les monstres gagnent, même si tout le monde tombe ensemble. */
function checkEnd(s: CombatState, events: CombatEvent[]) {
  // Une frappe annoncée disparaît avec son lanceur.
  s.marks = s.marks.filter((m) => isActive(findUnit(s, m.unit)!));
  const alive = activeUnits(s);
  const winner: Side | null = !alive.some((u) => u.side === "players") ? "monsters"
    : !alive.some((u) => u.side === "monsters") ? "players" : null;
  if (!winner) return;
  s.phase = "ended";
  s.winner = winner;
  events.push({ type: "ended", winner });
}

// ---------- Sorts ----------

/** Raison du refus, ou null si le sort peut partir. Sert aussi à l'aperçu côté client et à l'IA. */
export function castRefusal(
  s: CombatState, content: Content, unit: Unit, spellId: string, target: Pos, from: Pos = unit.pos,
): Refusal | null {
  const spell = unit.spells.includes(spellId) ? content.spells[spellId] : undefined;
  if (!spell) return "unknown-spell";
  if (unit.ap < spell.ap) return "not-enough-ap";
  const last = unit.casts[spellId];
  if (last) {
    if (spell.everyTurns && unit.turns - last.turn < spell.everyTurns) return "cooldown";
    if (spell.perTurn && last.turn === unit.turns && last.count >= spell.perTurn) return "cast-limit";
  }
  const ground = terrain(s);
  if (!isWalkable(ground, target)) return "invalid-cell";
  const range = distance(from, target);
  if (range < spell.minRange || range > spell.maxRange) return "out-of-range";
  if (spell.straightLine && from.x !== target.x && from.y !== target.y) return "not-in-line";
  const others = activeUnits(s).filter((u) => u !== unit);
  if (spell.sight !== false && !hasLineOfSight(ground, from, target, others.map((u) => u.pos))) return "no-line-of-sight";
  const aimed = samePos(from, target) ? unit : others.find((u) => samePos(u.pos, target));
  if (spell.effects.some((e) => e.type === "stone")) return aimed ? "cell-taken" : null;
  if (spell.area === "single" && !(aimed && spell.effects.some((e) => concerns(e, unit, aimed)))) return "no-target";
  return null;
}

export function affectedCells(spell: Spell, target: Pos): Pos[] {
  if (spell.area === "single") return [target];
  if (spell.area === "cross") return [target, ...DIRECTIONS.map((d) => ({ x: target.x + d.x, y: target.y + d.y }))];
  const cells: Pos[] = [];
  for (let y = -spell.radius; y <= spell.radius; y++) {
    const wide = spell.radius - Math.abs(y);
    for (let x = -wide; x <= wide; x++) cells.push({ x: target.x + x, y: target.y + y });
  }
  return cells;
}

/** L'effet s'applique-t-il à ce combattant ? */
export const concerns = (effect: Effect, caster: Unit, unit: Unit) =>
  effect.who === "foes" ? unit.side !== caster.side : effect.who === "allies" ? unit.side === caster.side : effect.who === "others" ? unit !== caster : true;

function resolveCast(
  s: CombatState, content: Content, caster: Unit, spell: Spell, target: Pos, events: CombatEvent[],
) {
  caster.ap -= spell.ap;
  const last = caster.casts[spell.id];
  caster.casts[spell.id] = { turn: caster.turns, count: last?.turn === caster.turns ? last.count + 1 : 1 };
  events.push({ type: "cast", unit: caster.id, spell: spell.id, target: { x: target.x, y: target.y } });
  for (const effect of spell.effects) {
    if (effect.type !== "stone") continue;
    s.stones.push({ x: target.x, y: target.y, until: s.round + effect.rounds });
    events.push({ type: "stone", pos: { x: target.x, y: target.y } });
  }
  if (spell.windup) {
    const cells = affectedCells(spell, target).filter((c) => isWalkable(terrain(s), c));
    s.marks.push({ unit: caster.id, spell: spell.id, cells });
    events.push({ type: "marked", unit: caster.id, spell: spell.id, cells });
  } else strike(s, content, caster, spell, affectedCells(spell, target), events);
}

/** Applique un sort à tous ceux qui se tiennent sur ces cases. */
function strike(s: CombatState, content: Content, caster: Unit, spell: Spell, cells: Pos[], events: CombatEvent[]) {
  // Les cibles sont fixées avant les effets : une poussée ne change pas qui est touché.
  const targets = cells.map((c) => unitAt(s, c)).filter((u) => u !== undefined);
  for (const unit of targets) {
    // L'état est lu avant les effets : un sort ne profite pas de ce qu'il vient lui-même de poser.
    const combo = comboReady(s, caster, spell, unit) ? spell.combo : undefined;
    if (combo) events.push({ type: "combo", unit: unit.id, spell: spell.id });
    for (const effect of spell.effects) {
      if (isActive(unit) && concerns(effect, caster, unit)) applyEffect(s, content, caster, unit, spell, effect, combo, events);
    }
  }
}

function applyEffect(
  s: CombatState, content: Content, caster: Unit, target: Unit, spell: Spell, effect: Effect, combo: Combo | undefined, events: CombatEvent[],
) {
  const { rules } = content;
  const native = caster.element === spell.element ? rules.nativeBonus : 1;
  const rank = rankBonus(content, caster.ranks[spell.id]);
  switch (effect.type) {
    case "damage": {
      const amount = computeDamage(content, caster, target, spell.element, randomInt(s, effect.min, effect.max) * rank * (1 + (combo?.damage ?? 0) / 100));
      const lost = hurt(target, amount, "spell", events);
      const drain = combo?.lifesteal ?? effect.lifesteal;
      if (drain) heal(caster, Math.floor(lost * drain), events);
      const thorns = talentOf(content, target, "thorns");
      if (thorns && isActive(target) && caster.side !== target.side && distance(caster.pos, target.pos) === 1) hurt(caster, thorns.damage, "thorns", events);
      break;
    }
    case "heal":
      heal(target, scaled(randomInt(s, effect.min, effect.max) * native * rank * (1 + (talentOf(content, caster, "healing")?.percent ?? 0) / 100)), events);
      break;
    case "shield":
      target.shield = Math.max(target.shield, scaled(effect.amount * native * rank));
      events.push({ type: "shielded", unit: target.id, amount: target.shield });
      break;
    case "push":
      push(s, content, caster, target, combo?.push ?? effect.cells, events);
      break;
    case "burn":
      target.burnTurns = Math.max(target.burnTurns, rules.burnTurns + (talentOf(content, caster, "burn")?.turns ?? 0));
      events.push({ type: "status", unit: target.id, status: "burn" });
      break;
    case "soak":
      target.soakTurns = rules.stateTurns;
      events.push({ type: "status", unit: target.id, status: "soak" });
      break;
    case "slow":
      // Sans cumul : seul le plus fort ralentissement compte.
      target.slowed = Math.max(target.slowed, effect.mp ?? rules.slowMp);
      target.slowTurns = rules.stateTurns;
      events.push({ type: "status", unit: target.id, status: "slow" });
      break;
    case "haste":
      if (target === caster) target.mp += effect.mp; else target.hasted = Math.max(target.hasted, effect.mp);
      events.push({ type: "status", unit: target.id, status: "haste" });
      break;
  }
}

/** Seuls les dégâts, soins et boucliers montent avec le rang : les autres sorts ne s'améliorent pas. */
export const hasRanks = (spell: Spell) => spell.effects.some((e) => e.type === "damage" || e.type === "heal" || e.type === "shield");
/** Multiplicateur d'un sort selon son rang. */
export const rankBonus = (content: Content, rank = 1) => 1 + content.rules.spellRankBonus * (rank - 1);

/** Arrondi inférieur, protégé contre les erreurs du type 11,999999. */
const scaled = (value: number) => Math.floor(value + 1e-9);

export function affinity(content: Content, attack: string, defense: string): number {
  if (content.elements[attack]?.beats.includes(defense)) return content.rules.strongMultiplier;
  if (content.elements[defense]?.beats.includes(attack)) return content.rules.weakMultiplier;
  return 1;
}

export function computeDamage(content: Content, caster: Unit, target: Unit, element: string, base: number): number {
  const shell = target.cracked > 0 ? 0 : target.shell;
  const resistance = Math.min((target.resistances[element] ?? 0) + shell, content.rules.maxResistance);
  const native = caster.element === element ? content.rules.nativeBonus : 1;
  const rage = talentOf(content, caster, "rage");
  const fury = rage && caster.hp < caster.maxHp * rage.below ? 1 + rage.percent / 100 : 1;
  const value = base * (1 + caster.power / 100) * native * fury * affinity(content, element, target.element) * (1 - resistance / 100);
  return Math.max(1, scaled(value));
}

/** Applique le bouclier puis les PV. Renvoie les PV réellement perdus. */
function hurt(unit: Unit, amount: number, cause: "spell" | "burn" | "collision" | "thorns", events: CombatEvent[]): number {
  const absorbed = Math.min(unit.shield, amount);
  const lost = Math.min(unit.hp, amount - absorbed);
  unit.shield -= absorbed;
  unit.hp -= lost;
  events.push({ type: "damaged", unit: unit.id, amount: lost, absorbed, cause });
  if (unit.hp === 0) events.push({ type: "knockedOut", unit: unit.id });
  return lost;
}

function heal(unit: Unit, amount: number, events: CombatEvent[]) {
  if (!isActive(unit)) return;
  const gained = Math.min(amount, unit.maxHp - unit.hp);
  if (gained <= 0) return;
  unit.hp += gained;
  events.push({ type: "healed", unit: unit.id, amount: gained });
}

/** Sens de la poussée : celui qui éloigne du lanceur. */
function away(caster: Unit, target: Unit): Pos {
  const dx = target.pos.x - caster.pos.x, dy = target.pos.y - caster.pos.y;
  return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
}
/** Une poussée de ce nombre de cases buterait-elle sur quelque chose ? */
function cornered(s: CombatState, caster: Unit, target: Unit, cells: number): boolean {
  const step = away(caster, target), ground = terrain(s);
  return Array.from({ length: cells }, (_, i) => ({ x: target.pos.x + step.x * (i + 1), y: target.pos.y + step.y * (i + 1) }))
    .some((p) => !isWalkable(ground, p) || unitAt(s, p) !== undefined);
}

/** Cette cible est-elle dans l'état dont profite l'enchaînement du sort ? */
export function comboReady(s: CombatState, caster: Unit, spell: Spell, target: Unit): boolean {
  if (!spell.combo || target.side === caster.side) return false;
  switch (spell.combo.on) {
    case "burning": return target.burnTurns > 0;
    case "soaked": return target.soakTurns > 0;
    case "slowed": return target.slowTurns > 0;
    case "cornered": return spell.effects.some((e) => e.type === "push" && cornered(s, caster, target, e.cells));
  }
}
/** Ennemis sur qui l'enchaînement est prêt. Contre un obstacle, seulement ceux que le sort atteint d'ici. */
export const comboTargets = (s: CombatState, content: Content, unit: Unit, spellId: string): Unit[] => {
  const spell = content.spells[spellId]!;
  return activeUnits(s).filter((u) => comboReady(s, unit, spell, u) && (spell.combo!.on !== "cornered" || castRefusal(s, content, unit, spellId, u.pos) === null));
};

function push(s: CombatState, content: Content, caster: Unit, target: Unit, cells: number, events: CombatEvent[]) {
  if (samePos(caster.pos, target.pos) || talentOf(content, target, "steady")) return;
  const step = away(caster, target);
  const ground = terrain(s);
  let moved = 0;
  while (moved < cells) {
    const next = { x: target.pos.x + step.x, y: target.pos.y + step.y };
    if (!isWalkable(ground, next) || unitAt(s, next)) break;
    target.pos = next;
    moved++;
  }
  if (moved > 0) events.push({ type: "pushed", unit: target.id, to: { ...target.pos } });
  if (moved === cells) return;
  hurt(target, Math.min(content.rules.collisionMax, (cells - moved) * content.rules.collisionDamage), "collision", events);
  if (target.shell > 0 && isActive(target)) {
    if (target.cracked === 0) events.push({ type: "status", unit: target.id, status: "cracked" });
    target.cracked = target.turns + 1;
  }
}
