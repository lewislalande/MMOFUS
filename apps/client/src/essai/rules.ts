/**
 * Essai d'un combat sans PA : une seule action par tour. Tous les joueurs choisissent en même temps,
 * leurs actions partent ensemble, puis tous les monstres jouent. Règles pures, sans affichage,
 * et sans lien avec le combat du vrai jeu.
 */
export type Pos = { x: number; y: number };
export type State = "burn" | "soak" | "slow";
export type Skill = {
  id: string; name: string; text: string; range: number; dmg: number; cd: number;
  /** « foe » : un ennemi. « cross » : une croix. « around » : autour de soi. « ally » : soi ou un allié. */
  aim: "foe" | "cross" | "around" | "ally";
  /** Se jette au contact de la cible avant de frapper. */
  dash?: boolean; push?: number; pull?: boolean; leaves?: State; heal?: number; shield?: number;
  /** Part des dégâts rendue au lanceur. */
  drain?: number;
  /** Sur une cible dans cet état : dégâts multipliés, ou poussée plus longue. */
  combo?: { on: State; times?: number; push?: number; drain?: number };
};
export type Unit = {
  id: string; name: string; sprite: string; element: string; side: "heroes" | "foes"; hp: number; max: number; pos: Pos; move: number;
  skills: Skill[]; cds: Record<string, number>; burn: number; soak: number; slow: number; shield: number; shieldFor: number; berries: number;
  /** Monstres : distance couverte juste avant de frapper au contact, et tours assommés. */
  lunge: number; stun: number; brain: "melee" | "shooter" | "boss"; plan: Plan | null;
};
/** Attaque annoncée : frappe ces cases au prochain tour des monstres. */
export type Plan = { cells: Pos[]; dmg: number; kind: "slam" | "charge" | "shot" };
export type Action = { type: "move"; to: Pos } | { type: "skill"; skill: string; target: Pos } | { type: "berry" } | { type: "wait" };
export type Event =
  | { t: "move"; id: string; to: Pos; fast?: boolean } | { t: "cast"; id: string; name: string; target: Pos; far: boolean; cells: Pos[] }
  | { t: "hit"; id: string; n: number; why?: string } | { t: "heal"; id: string; n: number } | { t: "shield"; id: string; n: number }
  | { t: "state"; id: string; state: State } | { t: "combo"; id: string } | { t: "ko"; id: string }
  | { t: "plan"; id: string; cells: Pos[] } | { t: "strike"; id: string; cells: Pos[] } | { t: "stun"; id: string };
export type Fight = { units: Unit[]; rocks: Pos[]; round: number; rng: number; over: "won" | "lost" | null };

export const SIZE = 9;
const RULES = { burn: 4, burnFor: 3, stateFor: 2, slowBy: 2, collision: 6, berry: 22, berries: 2, tired: 9, strong: 1.25, weak: 0.8, stunBonus: 1.5 };
const BEATS: Record<string, string> = { feu: "plante", plante: "eau", eau: "roche", roche: "feu" };

const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (p: Pos) => `${p.x},${p.y}`;
const DIRS: Pos[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
const inside = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < SIZE && p.y < SIZE;
export const alive = (f: Fight, side?: Unit["side"]) => f.units.filter((u) => u.hp > 0 && (!side || u.side === side));
export const at = (f: Fight, p: Pos) => f.units.find((u) => u.hp > 0 && same(u.pos, p));
const free = (f: Fight, p: Pos) => inside(p) && !f.rocks.some((r) => same(r, p)) && !at(f, p);
const roll = (f: Fight) => {
  f.rng = (f.rng + 0x6d2b79f5) >>> 0;
  let t = f.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const fork = (f: Fight): Fight => ({ ...f, units: f.units.map((u) => ({ ...u, pos: { ...u.pos }, cds: { ...u.cds } })) });

// ---------- Créatures, monstres et combats ----------

const s = (id: string, name: string, text: string, range: number, dmg: number, cd: number, more: Partial<Skill> = {}): Skill => ({ id, name, text, range, dmg, cd, aim: "foe", ...more });
export const HEROES: Record<string, { name: string; element: string; hp: number; skills: Skill[] }> = {
  cendrel: { name: "Kelly", element: "feu", hp: 52, skills: [
    s("tison", "Tison", "Frappe de près ou de loin", 3, 9, 0),
    s("brasier", "Brasier", "En croix, met en feu", 3, 6, 3, { aim: "cross", leaves: "burn" }),
    s("bond", "Bond ardent", "Saute sur la cible", 4, 10, 3, { dash: true }),
    s("embrasement", "Embrasement", "Doublé sur une cible en feu", 3, 12, 4, { combo: { on: "burn", times: 2 } }),
  ] },
  ondil: { name: "Ondil", element: "eau", hp: 66, skills: [
    s("jet", "Jet vif", "Trempe la cible", 3, 10, 0, { leaves: "soak" }),
    s("ressac", "Ressac", "Pousse de 2 cases, 4 si elle est trempée", 2, 11, 2, { push: 2, combo: { on: "soak", push: 4 } }),
    s("source", "Source vive", "Soigne un allié ou toi", 3, 0, 3, { aim: "ally", heal: 22 }),
    s("maree", "Grande marée", "Autour de toi, doublée si trempé", 2, 12, 3, { aim: "around", combo: { on: "soak", times: 2 } }),
  ] },
  frondin: { name: "Frondin", element: "plante", hp: 62, skills: [
    s("ronces", "Ronces", "Ralentit la cible", 2, 10, 0, { leaves: "slow" }),
    s("grappin", "Grappin de liane", "Attire la cible contre toi", 4, 10, 3, { pull: true, leaves: "slow" }),
    s("lien", "Lien de sève", "Te soigne, bien plus si elle est ralentie", 1, 14, 3, { drain: 0.5, combo: { on: "slow", times: 1.5, drain: 1 } }),
    s("floraison", "Floraison", "En croix, plus forte si ralentie", 3, 10, 4, { aim: "cross", combo: { on: "slow", times: 1.6 } }),
  ] },
  ammon: { name: "Ammon", element: "roche", hp: 72, skills: [
    s("corne", "Coup de corne", "Au contact", 1, 11, 0),
    s("charge", "Charge", "Fonce sur la cible et la pousse", 4, 10, 3, { dash: true, push: 2 }),
    s("rempart", "Rempart", "Bouclier de 16 pour 2 tours", 0, 0, 4, { aim: "ally", shield: 16 }),
    s("seisme", "Séisme", "Autour de toi", 2, 14, 4, { aim: "around" }),
  ] },
};
type Foe = { name: string; element: string; hp: number; dmg: number; range: number; move: number; lunge: number; brain: Unit["brain"]; leaves?: State };
const FOES: Record<string, Foe> = {
  "jeune-epineux": { name: "Jeune Épineux", element: "plante", hp: 17, dmg: 5, range: 1, move: 3, lunge: 2, brain: "melee" },
  epineux: { name: "Épineux", element: "plante", hp: 28, dmg: 7, range: 1, move: 3, lunge: 2, brain: "melee" },
  suiflore: { name: "Suiflore", element: "feu", hp: 22, dmg: 7, range: 1, move: 4, lunge: 3, brain: "melee" },
  crapierre: { name: "Crapierre", element: "roche", hp: 24, dmg: 5, range: 4, move: 2, lunge: 0, brain: "shooter" },
  roncours: { name: "Ronçours", element: "plante", hp: 105, dmg: 9, range: 1, move: 3, lunge: 2, brain: "boss" },
};
export const FIGHTS: { id: string; name: string; text: string; foes: string[]; rocks: Pos[] }[] = [
  { id: "facile", name: "Une rencontre", text: "Facile. Deux monstres qui foncent.", foes: ["epineux", "jeune-epineux"], rocks: [{ x: 2, y: 4 }, { x: 6, y: 4 }] },
  { id: "groupe", name: "Une bande", text: "Moyen. Un monstre rapide et un tireur qui vise des zones.", foes: ["suiflore", "epineux", "crapierre"], rocks: [{ x: 2, y: 4 }, { x: 6, y: 4 }, { x: 4, y: 3 }] },
  { id: "gardien", name: "Ronçours, le gardien", text: "Difficile. Lis ses attaques rouges : fais-le charger dans un rocher pour l'assommer.", foes: ["roncours", "jeune-epineux"], rocks: [{ x: 1, y: 2 }, { x: 7, y: 2 }, { x: 1, y: 6 }, { x: 7, y: 6 }] },
];

export function start(fightId: string, team: string[], seed: number): Fight {
  const fight = FIGHTS.find((x) => x.id === fightId)!;
  const base = { cds: {}, burn: 0, soak: 0, slow: 0, shield: 0, shieldFor: 0, stun: 0, plan: null, lunge: 0 };
  const column = (n: number, i: number) => 4 + (n === 1 ? 0 : (i - (n - 1) / 2) * 2);
  const heroes = team.map((id, i): Unit => {
    const h = HEROES[id]!;
    return { ...base, cds: {}, id: `h${i}`, name: h.name, sprite: id, element: h.element, side: "heroes", hp: h.hp, max: h.hp, pos: { x: Math.floor(column(team.length, i)), y: 6 }, move: 3, skills: h.skills, berries: RULES.berries, brain: "melee" };
  });
  const foes = fight.foes.map((id, i): Unit => {
    const m = FOES[id]!, hp = Math.round(m.hp * (1 + 0.7 * (team.length - 1)));
    const skill: Skill = { id: "frappe", name: "Frappe", text: "", range: m.range, dmg: m.dmg, cd: 0, aim: "foe" };
    return { ...base, cds: {}, id: `m${i}`, name: m.name, sprite: id, element: m.element, side: "foes", hp, max: hp, pos: { x: Math.floor(column(fight.foes.length, i)), y: 2 }, move: m.move, lunge: m.lunge, skills: [skill], berries: 0, brain: m.brain };
  });
  return { units: [...heroes, ...foes], rocks: fight.rocks, round: 1, rng: seed >>> 0, over: null };
}

// ---------- Déplacements et visée ----------

/** Cases atteignables, avec leur distance. On traverse ses alliés, mais on ne s'arrête pas dessus. */
export function reach(f: Fight, u: Unit, steps = Math.max(1, u.move + haste(f, u) - (u.slow > 0 ? RULES.slowBy : 0))): Map<string, { pos: Pos; cost: number; from: string | null }> {
  const seen = new Map<string, { pos: Pos; cost: number; from: string | null }>([[key(u.pos), { pos: u.pos, cost: 0, from: null }]]);
  const queue = [u.pos];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!, cost = seen.get(key(p))!.cost;
    if (cost >= steps) continue;
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y }, who = at(f, n);
      if (seen.has(key(n)) || !inside(n) || f.rocks.some((r) => same(r, n)) || (who && who.side !== u.side)) continue;
      seen.set(key(n), { pos: n, cost: cost + 1, from: key(p) });
      queue.push(n);
    }
  }
  return seen;
}
const stops = (f: Fight, u: Unit, steps?: number) => [...reach(f, u, steps).values()].filter((c) => c.cost === 0 || !at(f, c.pos));
/** Un rocher bloque la vue ; une créature, jamais : la mêlée reste lisible. */
export function sees(f: Fight, a: Pos, b: Pos): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  return !f.rocks.some((r) => !same(r, a) && !same(r, b) && r.x >= Math.min(a.x, b.x) && r.x <= Math.max(a.x, b.x) && r.y >= Math.min(a.y, b.y) && r.y <= Math.max(a.y, b.y)
    && 2 * Math.abs(dx * (r.y - a.y) - dy * (r.x - a.x)) < Math.abs(dx) + Math.abs(dy));
}
/** Où un bond atterrit : la case libre la plus proche, au contact de la cible. */
const landing = (f: Fight, u: Unit, target: Pos) => dist(u.pos, target) === 1 ? u.pos
  : DIRS.map((d) => ({ x: target.x + d.x, y: target.y + d.y })).filter((p) => free(f, p)).sort((a, b) => dist(a, u.pos) - dist(b, u.pos))[0];
export function canCast(f: Fight, u: Unit, skill: Skill, target: Pos): boolean {
  if ((u.cds[skill.id] ?? 0) > 0) return false;
  if (skill.aim === "around") return same(target, u.pos) && alive(f).some((x) => x.side !== u.side && dist(x.pos, u.pos) <= skill.range);
  if (dist(u.pos, target) > skill.range || !inside(target) || !sees(f, u.pos, target)) return false;
  const who = at(f, target);
  if (skill.aim === "ally") return who?.side === u.side && (!skill.heal || who.hp < who.max);
  if (skill.aim === "cross") return cellsOf(skill, target).some((c) => { const x = at(f, c); return x !== undefined && x.side !== u.side; });
  return who !== undefined && who.side !== u.side && (!skill.dash || landing(f, u, target) !== undefined);
}
export function cellsOf(skill: Skill, target: Pos): Pos[] {
  if (skill.aim === "cross") return [target, ...DIRS.map((d) => ({ x: target.x + d.x, y: target.y + d.y }))].filter(inside);
  if (skill.aim !== "around") return [target];
  return Array.from({ length: SIZE * SIZE }, (_, i) => ({ x: i % SIZE, y: Math.floor(i / SIZE) })).filter((p) => dist(p, target) <= skill.range && !same(p, target));
}
export const legal = (f: Fight, u: Unit, a: Action): boolean =>
  a.type === "wait" ? true : a.type === "berry" ? u.berries > 0 && u.hp < u.max
    : a.type === "move" ? free(f, a.to) && reach(f, u).has(key(a.to)) : u.skills.some((x) => x.id === a.skill && canCast(f, u, x, a.target));

// ---------- Effets ----------

/** Les combats qui traînent deviennent dangereux : +15 % de dégâts ennemis par tour après le neuvième. */
export const fury = (f: Fight) => 1 + 0.15 * Math.max(0, f.round - RULES.tired);
/** Et leurs monstres plus rapides : personne ne fuit sans fin. */
const haste = (f: Fight, u: Unit) => (u.side === "foes" ? Math.floor(Math.max(0, f.round - 6) / 3) : 0);
export function power(f: Fight, from: Unit, to: Unit, skill: Skill): number {
  const combo = skill.combo && to[skill.combo.on] > 0 ? skill.combo.times ?? 1 : 1;
  const type = BEATS[from.element] === to.element ? RULES.strong : BEATS[to.element] === from.element ? RULES.weak : 1;
  return skill.dmg * combo * type * (to.stun > 0 ? RULES.stunBonus : 1) * (from.side === "foes" ? fury(f) : 1);
}
function hurt(f: Fight, u: Unit, n: number, ev: Event[], why?: string): number {
  if (u.hp <= 0) return 0;
  const blocked = Math.min(u.shield, n), lost = Math.min(u.hp, n - blocked);
  u.shield -= blocked;
  u.hp -= lost;
  ev.push({ t: "hit", id: u.id, n: lost, ...(why ? { why } : {}) });
  if (u.hp === 0) { u.plan = null; ev.push({ t: "ko", id: u.id }); }
  return lost;
}
function shove(f: Fight, from: Pos, u: Unit, cells: number, ev: Event[]) {
  const dx = u.pos.x - from.x, dy = u.pos.y - from.y;
  const d = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
  let done = 0;
  for (; done < cells; done++) {
    const n = { x: u.pos.x + d.x, y: u.pos.y + d.y };
    if (!free(f, n)) break;
    u.pos = n;
  }
  if (done) ev.push({ t: "move", id: u.id, to: u.pos, fast: true });
  if (done < cells) hurt(f, u, RULES.collision, ev, "choc");
}
function mend(u: Unit, n: number, ev: Event[]) {
  const gain = Math.min(u.max - u.hp, Math.round(n));
  if (u.hp <= 0 || gain <= 0) return;
  u.hp += gain;
  ev.push({ t: "heal", id: u.id, n: gain });
}
function mark(u: Unit, state: State, ev: Event[]) {
  if (u.hp <= 0) return;
  u[state] = state === "burn" ? RULES.burnFor : RULES.stateFor;
  ev.push({ t: "state", id: u.id, state });
}
function cast(f: Fight, u: Unit, skill: Skill, target: Pos, ev: Event[]) {
  // Compté dès ce tour : « 3 tours » veut dire libre trois tours plus tard.
  if (skill.cd > 0) u.cds[skill.id] = skill.cd;
  const who = at(f, target), cells = cellsOf(skill, target);
  if (skill.dash && who) {
    const spot = landing(f, u, target)!;
    if (!same(spot, u.pos)) { u.pos = { ...spot }; ev.push({ t: "move", id: u.id, to: u.pos, fast: true }); }
  }
  ev.push({ t: "cast", id: u.id, name: skill.name, target, far: !skill.dash && skill.aim !== "around" && dist(u.pos, target) > 1, cells });
  if (skill.aim === "ally") {
    if (!who) return;
    if (skill.heal) mend(who, skill.heal, ev);
    if (skill.shield) { who.shield = skill.shield; who.shieldFor = 2; ev.push({ t: "shield", id: who.id, n: skill.shield }); }
    return;
  }
  for (const v of cells.map((c) => at(f, c)).filter((x) => x !== undefined && x.side !== u.side) as Unit[]) {
    const combo = skill.combo && v[skill.combo.on] > 0 ? skill.combo : undefined;
    if (combo) ev.push({ t: "combo", id: v.id });
    const lost = hurt(f, v, Math.max(1, Math.round(power(f, u, v, skill) * (0.9 + roll(f) * 0.2))), ev);
    const drain = combo?.drain ?? skill.drain;
    if (drain) mend(u, lost * drain, ev);
    if (v.hp <= 0) continue;
    if (skill.pull && dist(u.pos, v.pos) > 1 && v.brain !== "boss") {
      const spot = DIRS.map((d) => ({ x: u.pos.x + d.x, y: u.pos.y + d.y })).filter((p) => free(f, p)).sort((a, b) => dist(a, v.pos) - dist(b, v.pos))[0];
      if (spot) { v.pos = spot; ev.push({ t: "move", id: v.id, to: spot, fast: true }); }
    }
    const push = combo?.push ?? skill.push;
    if (push) shove(f, u.pos, v, v.brain === "boss" ? 1 : push, ev);
    if (skill.leaves) mark(v, skill.leaves, ev);
  }
}
/** Dernière case libre du trajet, si un autre est arrivé avant. */
function walk(f: Fight, u: Unit, to: Pos, ev: Event[]) {
  const map = reach(f, u);
  for (let k: string | null = key(to); k; k = map.get(k)?.from ?? null) {
    const c = map.get(k);
    if (!c || c.cost === 0) return;
    if (at(f, c.pos)) continue;
    u.pos = { ...c.pos };
    ev.push({ t: "move", id: u.id, to: u.pos });
    return;
  }
}

function judge(f: Fight) { if (!f.over) f.over = alive(f, "heroes").length === 0 ? "lost" : alive(f, "foes").length === 0 ? "won" : null; }

/** Les joueurs, dans l'ordre où ils ont validé. Une attaque suit sa cible si elle est encore à portée. */
export function playHeroes(f: Fight, orders: { id: string; action: Action }[]): Event[] {
  const ev: Event[] = [];
  const aimed = orders.map(({ action }) => (action.type === "skill" ? at(f, action.target)?.id : undefined));
  orders.forEach(({ id, action }, i) => {
    const u = f.units.find((x) => x.id === id)!;
    if (u.hp <= 0 || f.over) return;
    if (action.type === "move") walk(f, u, action.to, ev);
    if (action.type === "berry" && u.berries > 0) { u.berries--; mend(u, RULES.berry, ev); }
    if (action.type === "skill") {
      const skill = u.skills.find((x) => x.id === action.skill), prey = f.units.find((x) => x.id === aimed[i] && x.hp > 0);
      const target = prey && skill?.aim !== "around" ? prey.pos : action.target;
      if (skill && canCast(f, u, skill, target)) cast(f, u, skill, { ...target }, ev);
      else {
        // Sa cible vient de tomber : il frappe un autre ennemi à portée plutôt que de perdre son tour.
        const other = alive(f, "foes").find((x) => canCast(f, u, u.skills[0]!, x.pos));
        if (other) cast(f, u, u.skills[0]!, { ...other.pos }, ev);
      }
    }
    judge(f);
  });
  return ev;
}

/** Tous les monstres, puis la fin du tour. */
export function playFoes(f: Fight): Event[] {
  const ev: Event[] = [];
  for (const m of alive(f, "foes")) {
    if (f.over) break;
    if (m.stun > 0) { m.stun--; continue; }
    if (m.plan) { strike(f, m, ev); judge(f); continue; }
    if (m.brain === "boss" && f.round % 3 === 2 || m.brain === "shooter" && f.round % 3 === 2) { if (announce(f, m, ev)) continue; }
    think(f, m, ev);
    judge(f);
  }
  for (const u of alive(f)) {
    if (f.over) break;
    if (u.burn > 0) { u.burn--; hurt(f, u, RULES.burn, ev, "feu"); }
    if (u.soak > 0) u.soak--;
    if (u.slow > 0) u.slow--;
    if (u.shieldFor > 0 && --u.shieldFor === 0) u.shield = 0;
    for (const k of Object.keys(u.cds)) u.cds[k] = Math.max(0, u.cds[k]! - 1);
    judge(f);
  }
  f.round++;
  return ev;
}
const nearest = (f: Fight, m: Unit) => alive(f, "heroes").sort((a, b) => dist(a.pos, m.pos) - dist(b.pos, m.pos) || a.hp - b.hp)[0];
function think(f: Fight, m: Unit, ev: Event[]) {
  const skill = m.skills[0]!;
  // Frapper, en se jetant sur la cible s'il le faut. Le plus blessé à portée d'abord.
  const leap = stops(f, m, (m.slow > 0 ? 0 : m.lunge) + haste(f, m)).sort((a, b) => a.cost - b.cost);
  for (const prey of alive(f, "heroes").sort((a, b) => a.hp - b.hp)) {
    const spot = leap.find((c) => dist(c.pos, prey.pos) <= skill.range && sees(f, c.pos, prey.pos));
    if (!spot) continue;
    if (spot.cost > 0) { m.pos = { ...spot.pos }; ev.push({ t: "move", id: m.id, to: m.pos, fast: true }); }
    return cast(f, m, skill, { ...prey.pos }, ev);
  }
  const prey = nearest(f, m);
  if (!prey) return;
  const best = stops(f, m).sort((a, b) => Math.abs(dist(a.pos, prey.pos) - skill.range) - Math.abs(dist(b.pos, prey.pos) - skill.range) || Number(sees(f, b.pos, prey.pos)) - Number(sees(f, a.pos, prey.pos)) || a.cost - b.cost)[0]!;
  if (best.cost > 0) { m.pos = { ...best.pos }; ev.push({ t: "move", id: m.id, to: m.pos }); }
}
function announce(f: Fight, m: Unit, ev: Event[]): boolean {
  const prey = nearest(f, m);
  if (!prey) return false;
  let plan: Plan;
  if (m.brain === "shooter") plan = { kind: "shot", dmg: 12, cells: [prey.pos, ...DIRS.map((d) => ({ x: prey.pos.x + d.x, y: prey.pos.y + d.y }))].filter(inside) };
  else if (dist(m.pos, prey.pos) <= 2) plan = { kind: "slam", dmg: 17, cells: cellsOf({ aim: "around", range: 2 } as Skill, m.pos) };
  else {
    // Charge : tout droit vers la cible, jusqu'au premier rocher ou au bord.
    const dx = prey.pos.x - m.pos.x, dy = prey.pos.y - m.pos.y;
    const d = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }, side = { x: d.y, y: d.x };
    const cells: Pos[] = [];
    for (let p = { x: m.pos.x + d.x, y: m.pos.y + d.y }; inside(p); p = { x: p.x + d.x, y: p.y + d.y }) {
      cells.push(p);
      if (f.rocks.some((r) => same(r, p))) break;
      for (const k of [-1, 1]) { const q = { x: p.x + side.x * k, y: p.y + side.y * k }; if (inside(q)) cells.push(q); }
    }
    plan = { kind: "charge", dmg: 17, cells };
  }
  m.plan = plan;
  ev.push({ t: "plan", id: m.id, cells: plan.cells });
  return true;
}
function strike(f: Fight, m: Unit, ev: Event[]) {
  const { cells, dmg, kind } = m.plan!;
  m.plan = null;
  ev.push({ t: "strike", id: m.id, cells });
  const hit = cells.map((c) => at(f, c)).filter((u) => u?.side === "heroes") as Unit[];
  if (kind === "charge" && cells.length) {
    // La ligne centrale commence à côté de lui. Un joueur l'arrête, un rocher l'assomme.
    const d = { x: Math.sign(cells[0]!.x - m.pos.x), y: Math.sign(cells[0]!.y - m.pos.y) };
    const from = { ...m.pos };
    for (let p = { x: m.pos.x + d.x, y: m.pos.y + d.y }; free(f, p) && cells.some((c) => same(c, p)); p = { x: p.x + d.x, y: p.y + d.y }) m.pos = p;
    if (!same(from, m.pos)) ev.push({ t: "move", id: m.id, to: m.pos, fast: true });
    const next = { x: m.pos.x + d.x, y: m.pos.y + d.y };
    if (f.rocks.some((r) => same(r, next))) { m.stun = 2; ev.push({ t: "stun", id: m.id }); }
  }
  for (const u of hit) hurt(f, u, Math.round(dmg * fury(f)), ev);
}

// ---------- Robots ----------

export function options(f: Fight, u: Unit): Action[] {
  const out: Action[] = [];
  for (const k of u.skills) {
    const spots = k.aim === "around" ? [u.pos] : k.aim === "ally" ? alive(f, u.side).map((x) => x.pos) : k.aim === "foe" ? alive(f, "foes").map((x) => x.pos) : alive(f, "foes").flatMap((x) => cellsOf(k, x.pos));
    for (const target of spots) if (canCast(f, u, k, target)) out.push({ type: "skill", skill: k.id, target: { ...target } });
  }
  if (u.berries > 0 && u.max - u.hp >= 18) out.push({ type: "berry" });
  for (const c of stops(f, u)) if (c.cost > 0) out.push({ type: "move", to: c.pos });
  return out.length ? out : [{ type: "wait" }];
}
/** Bon joueur : essaie chaque action, laisse passer les monstres, garde la meilleure situation. Sert aussi d'allié. */
export function smart(f: Fight, id: string): Action {
  let best: Action = { type: "wait" }, top = -Infinity;
  const me = f.units.find((u) => u.id === id)!;
  for (const action of options(f, me)) {
    const g = fork(f);
    playHeroes(g, [{ id, action }]);
    if (!g.over) playFoes(g);
    const u = g.units.find((x) => x.id === id)!;
    let score = g.over === "won" ? 1000 : g.over === "lost" ? -1000 : 0;
    score += u.hp + 0.4 * u.shield - (u.hp <= 0 ? 60 : 0) + 8 * u.berries;
    for (const a of alive(g, "heroes")) if (a.id !== id) score += 0.6 * a.hp;
    for (const m of g.units) if (m.side === "foes" && m.hp > 0) {
      score -= m.hp + 14 - Math.min(m.hp, m.burn * RULES.burn) - (m.stun > 0 ? 12 : 0) + 1.5 * dist(m.pos, u.pos);
      if (u.skills.some((k) => k.combo && m[k.combo.on] > 0 && (u.cds[k.id] ?? 0) === 0)) score += 4;
    }
    for (const k of u.skills) score -= 0.8 * (u.cds[k.id] ?? 0);
    if (score > top) { top = score; best = action; }
  }
  return best;
}
/** Tire dès qu'il peut, et recule dès qu'on l'approche : le « kite and run » d'aujourd'hui. */
export function runner(f: Fight, id: string): Action {
  const u = f.units.find((x) => x.id === id)!, near = (p: Pos) => Math.min(...alive(f, "foes").map((m) => dist(m.pos, p)));
  const all = options(f, u), hits = all.filter((a) => a.type === "skill"), moves = all.filter((a) => a.type === "move");
  if (near(u.pos) <= 2 && moves.length) {
    const back = moves.sort((a, b) => near((b as { to: Pos }).to) - near((a as { to: Pos }).to))[0] as { type: "move"; to: Pos };
    if (near(back.to) > near(u.pos)) return back;
  }
  return hits[0] ?? moves.sort((a, b) => near((a as { to: Pos }).to) - near((b as { to: Pos }).to))[0] ?? { type: "wait" };
}
/** Attaque au hasard, avance sinon. */
export function wild(f: Fight, id: string): Action {
  const u = f.units.find((x) => x.id === id)!, near = (p: Pos) => Math.min(...alive(f, "foes").map((m) => dist(m.pos, p)));
  const all = options(f, u), hits = all.filter((a) => a.type === "skill");
  if (hits.length) return hits[(f.rng >>> 5) % hits.length]!;
  return all.filter((a) => a.type === "move").sort((a, b) => near((a as { to: Pos }).to) - near((b as { to: Pos }).to))[0] ?? { type: "wait" };
}
export type Bot = (f: Fight, id: string) => Action;
export function simulate(fight: string, team: string[], seed: number, bot: Bot): Fight {
  const f = start(fight, team, seed);
  while (!f.over && f.round <= 60) {
    // Choix simultanés : chacun décide sans connaître celui des autres.
    playHeroes(f, alive(f, "heroes").map((u) => ({ id: u.id, action: bot(f, u.id) })));
    if (!f.over) playFoes(f);
  }
  return f;
}
