/**
 * Essai d'un combat rapide : 6 PA par tour, à partager entre pas et attaques. Tous les joueurs préparent
 * leur tour en même temps, les tours partent ensemble, puis tous les monstres jouent. Règles pures, sans affichage,
 * et sans lien avec le combat du vrai jeu.
 */
export type Pos = { x: number; y: number };
export type State = "burn" | "soak" | "slow";
export type Skill = {
  id: string; name: string; text: string; range: number; dmg: number; cd: number; ap: number;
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
  skills: Skill[]; cds: Record<string, number>; /** PA restants, et a-t-il déjà frappé ce tour ? */ ap: number; struck: boolean; burn: number; soak: number; slow: number; shield: number; shieldFor: number; berries: number;
  /** Monstres : distance couverte juste avant de frapper au contact, et tours assommés. */
  lunge: number; stun: number; /** Gardien sous la moitié de ses PV : il enchaîne. */ rage: boolean; brain: "melee" | "shooter" | "boss"; plan: Plan | null;
};
/** Attaque annoncée : frappe ces cases au prochain tour des monstres. */
export type Plan = { cells: Pos[]; dmg: number; kind: "slam" | "charge" | "shot" };
/** `who` : la créature visée, pour la suivre si elle a bougé. */
export type Step = { type: "move"; to: Pos } | { type: "skill"; skill: string; target: Pos; who?: string | undefined } | { type: "berry" };
export type Order = { id: string; steps: Step[] };
export type Event =
  | { t: "move"; id: string; to: Pos; fast?: boolean } | { t: "cast"; id: string; name: string; target: Pos; far: boolean; cells: Pos[] }
  | { t: "hit"; id: string; n: number; why?: string } | { t: "heal"; id: string; n: number } | { t: "shield"; id: string; n: number }
  | { t: "state"; id: string; state: State } | { t: "combo"; id: string } | { t: "ko"; id: string }
  | { t: "plan"; id: string; cells: Pos[] } | { t: "strike"; id: string; cells: Pos[] } | { t: "stun"; id: string } | { t: "rage"; id: string };
/** « together » : tous les joueurs préparent leur tour en même temps. « turns » : chacun joue à son tour, tout de suite. */
export type Mode = "together" | "turns";
export type Fight = { units: Unit[]; rocks: Pos[]; round: number; rng: number; over: "won" | "lost" | null; /** Ordre de jeu et place de celui qui joue, pour « turns ». */ order: string[]; turn: number };

export const SIZE = 9;
/** `moreHp`, `moreDmg` : PV et dégâts des monstres en plus, par joueur après le premier. */
const RULES = { /** Après ce tour, plus d'attaques annoncées : ils poursuivent. */ patience: 14, moreHp: 0.9, moreDmg: 0.25, burn: 4, burnFor: 3, stateFor: 2, slowBy: 2, collision: 6, berry: 22, berries: 2, tired: 11, strong: 1.25, weak: 0.8, stunBonus: 1.5 };
export const AP = 6, BERRY_AP = 3, MAX_STEPS = 8;
/** Reculer après avoir frappé coûte double : c'est ce qui casse le « tire et recule ». */
export const stepCost = (u: Unit) => (u.struck ? 2 : 1);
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

const s = (id: string, name: string, text: string, range: number, dmg: number, cd: number, more: Partial<Skill> = {}): Skill => ({ id, name, text, range, dmg, cd, ap: 3, aim: "foe", ...more });
export const HEROES: Record<string, { name: string; element: string; hp: number; skills: Skill[] }> = {
  cendrel: { name: "Kelly", element: "feu", hp: 58, skills: [
    s("tison", "Tison", "Frappe de près ou de loin", 3, 9, 0),
    s("brasier", "Brasier", "En croix, met en feu", 3, 6, 3, { aim: "cross", leaves: "burn" }),
    s("bond", "Bond ardent", "Saute sur la cible", 4, 12, 3, { ap: 4, dash: true }),
    s("embrasement", "Embrasement", "Doublé sur une cible en feu", 3, 12, 4, { combo: { on: "burn", times: 2 } }),
  ] },
  ondil: { name: "Ondil", element: "eau", hp: 66, skills: [
    s("jet", "Jet vif", "Trempe la cible", 3, 12, 0, { leaves: "soak" }),
    s("ressac", "Ressac", "Pousse de 2 cases, 4 si elle est trempée", 2, 11, 2, { push: 2, combo: { on: "soak", push: 4 } }),
    s("source", "Source vive", "Soigne un allié ou toi", 3, 0, 3, { aim: "ally", heal: 22 }),
    s("maree", "Grande marée", "Autour de toi, doublée si trempé", 2, 12, 3, { aim: "around", combo: { on: "soak", times: 2 } }),
  ] },
  frondin: { name: "Frondin", element: "plante", hp: 62, skills: [
    s("ronces", "Ronces", "Ralentit la cible", 2, 10, 0, { leaves: "slow" }),
    s("grappin", "Grappin de liane", "Attire la cible contre toi", 4, 10, 3, { ap: 4, pull: true, leaves: "slow" }),
    s("lien", "Lien de sève", "Te soigne, bien plus si elle est ralentie", 1, 14, 3, { drain: 0.5, combo: { on: "slow", times: 1.5, drain: 1 } }),
    s("floraison", "Floraison", "En croix, plus forte si ralentie", 3, 10, 4, { aim: "cross", combo: { on: "slow", times: 1.6 } }),
  ] },
  ammon: { name: "Ammon", element: "roche", hp: 80, skills: [
    s("corne", "Coup de corne", "Au contact", 1, 13, 0),
    s("charge", "Charge", "Fonce sur la cible et la pousse", 4, 13, 3, { ap: 4, dash: true, push: 2 }),
    s("rempart", "Rempart", "Bouclier de 16 pour 2 tours", 0, 0, 4, { aim: "ally", shield: 16 }),
    s("seisme", "Séisme", "Autour de toi", 2, 17, 3, { ap: 4, aim: "around" }),
  ] },
};
type Foe = { name: string; element: string; hp: number; dmg: number; range: number; move: number; lunge: number; brain: Unit["brain"]; leaves?: State };
const FOES: Record<string, Foe> = {
  "jeune-epineux": { name: "Jeune Épineux", element: "plante", hp: 34, dmg: 8, range: 1, move: 3, lunge: 2, brain: "melee" },
  epineux: { name: "Épineux", element: "plante", hp: 56, dmg: 9, range: 1, move: 3, lunge: 2, brain: "melee" },
  suiflore: { name: "Suiflore", element: "feu", hp: 46, dmg: 8, range: 1, move: 4, lunge: 3, brain: "melee", leaves: "burn" },
  crapierre: { name: "Crapierre", element: "roche", hp: 46, dmg: 8, range: 4, move: 3, lunge: 0, brain: "shooter" },
  roncours: { name: "Ronçours", element: "plante", hp: 210, dmg: 14, range: 1, move: 3, lunge: 2, brain: "boss" },
};
export const FIGHTS: { id: string; name: string; text: string; foes: string[]; rocks: Pos[] }[] = [
  { id: "facile", name: "Une rencontre", text: "Facile. Deux monstres qui foncent.", foes: ["epineux", "jeune-epineux"], rocks: [{ x: 2, y: 4 }, { x: 6, y: 4 }] },
  { id: "groupe", name: "Une bande", text: "Moyen. Un monstre rapide qui brûle et un tireur qui fuit le contact.", foes: ["suiflore", "epineux", "crapierre"], rocks: [{ x: 2, y: 4 }, { x: 6, y: 4 }, { x: 4, y: 3 }] },
  { id: "gardien", name: "Ronçours, le gardien", text: "Difficile. Lis ses attaques rouges : fais-le charger dans un rocher pour l'assommer. À la moitié de ses PV, il se met en colère.", foes: ["roncours", "jeune-epineux"], rocks: [{ x: 1, y: 2 }, { x: 7, y: 2 }, { x: 1, y: 6 }, { x: 7, y: 6 }] },
];

export function start(fightId: string, team: string[], seed: number, names: string[] = []): Fight {
  const fight = FIGHTS.find((x) => x.id === fightId)!;
  const base = { cds: {}, ap: AP, struck: false, burn: 0, soak: 0, slow: 0, shield: 0, shieldFor: 0, stun: 0, rage: false, plan: null, lunge: 0 };
  const column = (n: number, i: number) => 4 + (n === 1 ? 0 : (i - (n - 1) / 2) * 2);
  const heroes = team.map((id, i): Unit => {
    const h = HEROES[id]!;
    return { ...base, cds: {}, id: `h${i}`, name: names[i] || h.name, sprite: id, element: h.element, side: "heroes", hp: h.hp, max: h.hp, pos: { x: Math.floor(column(team.length, i)), y: 6 }, move: 3, skills: h.skills, berries: RULES.berries, brain: "melee" };
  });
  const foes = fight.foes.map((id, i): Unit => {
    const m = FOES[id]!, hp = Math.round(m.hp * (1 + RULES.moreHp * (team.length - 1))), dmg = m.dmg * (1 + RULES.moreDmg * (team.length - 1));
    const skill: Skill = { id: "frappe", name: "Frappe", text: "", range: m.range, dmg, cd: 0, ap: 0, aim: "foe", ...(m.leaves ? { leaves: m.leaves } : {}) };
    return { ...base, cds: {}, id: `m${i}`, name: m.name, sprite: id, element: m.element, side: "foes", hp, max: hp, pos: { x: Math.floor(column(fight.foes.length, i)), y: 2 }, move: m.move, lunge: m.lunge, skills: [skill], berries: 0, brain: m.brain };
  });
  // Joueurs et monstres alternent : personne n'attend longtemps.
  const order = Array.from({ length: Math.max(heroes.length, foes.length) }, (_, i) => [heroes[i], foes[i]]).flat().flatMap((u) => (u ? [u.id] : []));
  return { units: [...heroes, ...foes], rocks: fight.rocks, round: 1, rng: seed >>> 0, over: null, order, turn: 0 };
}

// ---------- Déplacements et visée ----------

/** Cases atteignables, avec leur distance. On traverse ses alliés, mais on ne s'arrête pas dessus. */
export function reach(f: Fight, u: Unit, steps = u.side === "heroes" ? Math.floor(u.ap / stepCost(u)) : Math.max(1, u.move + haste(f, u) - (u.slow > 0 ? RULES.slowBy : 0))): Map<string, { pos: Pos; cost: number; from: string | null }> {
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
/** `blind` : sans tenir compte des rochers. */
export function canCast(f: Fight, u: Unit, skill: Skill, target: Pos, blind = false): boolean {
  if ((u.cds[skill.id] ?? 0) > 0 || (u.side === "heroes" && u.ap < skill.ap)) return false;
  if (skill.aim === "around") return same(target, u.pos) && alive(f).some((x) => x.side !== u.side && dist(x.pos, u.pos) <= skill.range);
  if (dist(u.pos, target) > skill.range || !inside(target) || (!blind && !sees(f, u.pos, target))) return false;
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
// ---------- Effets ----------

/** Les combats qui traînent deviennent dangereux : +15 % de dégâts ennemis par tour après le onzième. */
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
  if (u.side === "heroes") { u.ap -= skill.ap; u.struck = true; }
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
    if (u.side === "heroes") u.ap -= c.cost * stepCost(u);
    u.pos = { ...c.pos };
    ev.push({ t: "move", id: u.id, to: u.pos });
    return;
  }
}

function judge(f: Fight) { if (!f.over) f.over = alive(f, "heroes").length === 0 ? "lost" : alive(f, "foes").length === 0 ? "won" : null; }

/**
 * `seen` : la position de chacun quand les joueurs ont choisi leur tour. Une cible à portée à ce moment-là
 * est suivie, même si elle s'est éloignée depuis : bouger ne fait pas rater le sort d'un allié.
 */
function doStep(f: Fight, u: Unit, step: Step, ev: Event[], seen?: Map<string, Pos>) {
  if (u.hp <= 0 || f.over) return;
  if (step.type === "move") walk(f, u, step.to, ev);
  else if (step.type === "berry") { if (u.berries > 0 && u.ap >= BERRY_AP) { u.berries--; u.ap -= BERRY_AP; mend(u, RULES.berry, ev); } }
  else {
    const skill = u.skills.find((x) => x.id === step.skill), prey = f.units.find((x) => x.id === step.who && x.hp > 0);
    const target = skill?.aim === "around" ? u.pos : prey ? prey.pos : step.target;
    const was = prey && prey.id !== u.id ? seen?.get(prey.id) : undefined;
    const follow = () => skill !== undefined && was !== undefined && !same(was, target) && dist(u.pos, was) <= skill.range && sees(f, u.pos, was)
      && canCast(f, u, { ...skill, range: 2 * SIZE }, target, true);
    if (skill && (canCast(f, u, skill, target) || follow())) cast(f, u, skill, { ...target }, ev);
    else if (skill?.aim !== "ally") {
      // Sa cible est tombée ou partie : il frappe un autre ennemi à portée plutôt que de perdre ses PA.
      const other = alive(f, "foes").find((x) => canCast(f, u, u.skills[0]!, x.pos));
      if (other) cast(f, u, u.skills[0]!, { ...other.pos }, ev);
    }
  }
  judge(f);
}
/** Les tours des joueurs partent ensemble : tous les premiers pas, puis les actions, une chacun à la fois. */
export function playHeroes(f: Fight, orders: Order[]): Event[] {
  const ev: Event[] = [];
  const queue = orders.map(({ id, steps }) => ({ u: f.units.find((x) => x.id === id)!, steps: steps.slice(0, MAX_STEPS) }));
  const seen = new Map(f.units.map((u) => [u.id, { ...u.pos }]));
  for (const { u } of queue) { u.ap = AP; u.struck = false; }
  for (const q of queue) while (q.steps[0]?.type === "move") doStep(f, q.u, q.steps.shift()!, ev, seen);
  while (queue.some((q) => q.steps.length)) for (const q of queue) { const step = q.steps.shift(); if (step) doStep(f, q.u, step, ev, seen); }
  return ev;
}
/** Où l'on en sera après ces étapes, si tout se passe comme prévu. Personne ne tombe, pour ne rien révéler. */
export function ghost(f: Fight, id: string, steps: Step[]): Fight {
  const g = fork(f);
  g.rng = 1;
  for (const u of g.units) if (u.side === "foes" && u.hp > 0) u.hp = u.max = 1e6;
  playHeroes(g, [{ id, steps }]);
  return g;
}
/** Étapes reçues d'un joueur : rien d'autre que ce format. */
export function cleanSteps(raw: unknown): Step[] {
  if (!Array.isArray(raw)) return [];
  const cell = (p: unknown): Pos | null => { const q = p as Pos | null; return q && Number.isInteger(q.x) && Number.isInteger(q.y) && inside(q) ? { x: q.x, y: q.y } : null; };
  return raw.slice(0, MAX_STEPS).flatMap((s): Step[] => {
    if (s?.type === "berry") return [{ type: "berry" }];
    if (s?.type === "move") { const to = cell(s.to); return to ? [{ type: "move", to }] : []; }
    if (s?.type !== "skill" || typeof s.skill !== "string") return [];
    const target = cell(s.target);
    return target ? [{ type: "skill", skill: s.skill, target, ...(typeof s.who === "string" ? { who: s.who } : {}) }] : [];
  });
}

function foeTurn(f: Fight, m: Unit, ev: Event[]) {
  if (m.brain === "boss" && !m.rage && m.hp <= m.max / 2) { m.rage = true; ev.push({ t: "rage", id: m.id }); }
  if (m.stun > 0) m.stun--;
  else if (m.plan) {
    strike(f, m, ev);
    judge(f);
    // En colère, éviter la zone rouge ne suffit plus : il frappe encore. Sauf s'il s'est assommé.
    if (m.rage && m.stun === 0 && !f.over) think(f, m, ev);
  } else if ((m.brain === "boss" || m.brain === "shooter") && f.round % 2 === 0 && f.round <= RULES.patience && announce(f, m, ev)) {
    if (m.brain === "shooter") flee(f, m, ev);
    return;
  } else think(f, m, ev);
  judge(f);
}
/** Fin du tour d'une créature : brûlure, états et recharges. */
function tick(f: Fight, u: Unit, ev: Event[]) {
  u.ap = AP;
  u.struck = false;
  if (u.burn > 0) { u.burn--; hurt(f, u, RULES.burn, ev, "feu"); }
  if (u.soak > 0) u.soak--;
  if (u.slow > 0) u.slow--;
  for (const k of Object.keys(u.cds)) u.cds[k] = Math.max(0, u.cds[k]! - 1);
  judge(f);
}
const fade = (u: Unit) => { if (u.shieldFor > 0 && --u.shieldFor === 0) u.shield = 0; };
/** Tous les monstres, puis la fin du tour. */
export function playFoes(f: Fight): Event[] {
  const ev: Event[] = [];
  for (const m of alive(f, "foes")) if (!f.over) foeTurn(f, m, ev);
  for (const u of alive(f)) if (!f.over) { fade(u); tick(f, u, ev); }
  f.round++;
  return ev;
}

// ---------- Chacun son tour ----------

/** Un morceau de combat à montrer : la situation d'avant, ce qui se passe, la situation d'après. */
export type Beat = { before: Fight; events: Event[]; after: Fight };
/** Copie à montrer. Le tirage au sort reste secret. */
const shown = (g: Fight): Fight => ({ ...structuredClone(g), rng: 0 });
/** Celui qui joue, en mode « turns ». */
export const current = (f: Fight) => f.units.find((u) => u.id === f.order[f.turn])!;
/** Plus rien d'utile à faire : le tour se termine tout seul. */
export const spent = (u: Unit) => u.ap === 0 || (u.struck && u.ap < 2);
/** Un pas, une attaque ou une baie, joué tout de suite. Null si c'est impossible. */
export function actNow(f: Fight, id: string, step: Step): Beat | null {
  const u = current(f);
  if (f.over || u.id !== id || u.side !== "heroes") return null;
  const before = shown(f), had = u.ap, events: Event[] = [];
  doStep(f, u, step, events);
  return u.ap === had ? null : { before, events, after: shown(f) };
}
/** Cette action est-elle possible maintenant, avec les PA qui restent ? Ne change rien au combat. */
export const canAct = (f: Fight, id: string, step: Step) => actNow(structuredClone(f), id, step) !== null;
/** Termine le tour en cours et fait jouer les monstres jusqu'au prochain joueur debout. */
export function passTurn(f: Fight): Beat {
  const before = shown(f), events: Event[] = [];
  if (!f.over) tick(f, current(f), events);
  while (!f.over) {
    f.turn = (f.turn + 1) % f.order.length;
    if (f.turn === 0) f.round++;
    const u = current(f);
    if (u.hp <= 0) continue;
    if (u.side === "heroes") { fade(u); break; }
    foeTurn(f, u, events);
    if (!f.over && u.hp > 0) tick(f, u, events);
  }
  return { before, events, after: shown(f) };
}
/** Tour entier d'un robot. */
export function botTurn(f: Fight, bot: Bot = smart): Beat[] {
  const u = current(f), beats: Beat[] = [];
  for (const step of bot(f, u.id)) { const b = actNow(f, u.id, step); if (b) beats.push(b); if (f.over) return beats; }
  return [...beats, passTurn(f)];
}

const nearest = (f: Fight, m: Unit) => alive(f, "heroes").sort((a, b) => dist(a.pos, m.pos) - dist(b.pos, m.pos) || a.hp - b.hp)[0];
/** Un tireur collé s'éloigne, en gardant une cible en vue s'il le peut. */
function flee(f: Fight, m: Unit, ev: Event[]) {
  const foe = alive(f, "heroes"), gap = (p: Pos) => Math.min(...foe.map((h) => dist(h.pos, p)));
  if (gap(m.pos) > 2) return;
  const aims = (p: Pos) => Number(foe.some((h) => dist(h.pos, p) <= m.skills[0]!.range && sees(f, p, h.pos)));
  const best = stops(f, m).sort((a, b) => aims(b.pos) - aims(a.pos) || gap(b.pos) - gap(a.pos) || a.cost - b.cost)[0]!;
  if (best.cost > 0) { m.pos = { ...best.pos }; ev.push({ t: "move", id: m.id, to: m.pos }); }
}
function think(f: Fight, m: Unit, ev: Event[]) {
  const skill = m.skills[0]!;
  if (m.brain === "shooter") flee(f, m, ev);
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
  if (m.brain === "shooter") plan = { kind: "shot", dmg: 14, cells: [prey.pos, ...DIRS.map((d) => ({ x: prey.pos.x + d.x, y: prey.pos.y + d.y }))].filter(inside) };
  else if (dist(m.pos, prey.pos) <= 2) plan = { kind: "slam", dmg: 20, cells: cellsOf({ aim: "around", range: 2 } as Skill, m.pos) };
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
    plan = { kind: "charge", dmg: 20, cells };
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

const near = (f: Fight, p: Pos) => Math.min(99, ...alive(f, "foes").map((m) => dist(m.pos, p)));
function casts(f: Fight, u: Unit): Step[] {
  return u.skills.flatMap((k): Step[] => {
    const spots = k.aim === "around" ? [u.pos] : alive(f, k.aim === "ally" ? "heroes" : "foes").map((x) => x.pos);
    return spots.filter((p) => canCast(f, u, k, p)).map((p) => ({ type: "skill", skill: k.id, target: { ...p }, who: at(f, p)?.id }));
  });
}
/** Joue des étapes sur une copie. */
const after = (f: Fight, id: string, steps: Step[]) => { const g = fork(f); playHeroes(g, [{ id, steps }]); return g; };
/** Bon joueur : essaie des tours complets, laisse passer les monstres sur les meilleurs, garde la meilleure situation. Sert aussi d'allié. */
export function smart(f: Fight, id: string): Step[] {
  const me = f.units.find((x) => x.id === id)!;
  const found: { steps: Step[]; g: Fight; score: number }[] = [];
  const value = (g: Fight) => {
    const u = g.units.find((x) => x.id === id)!;
    let score = g.over === "won" ? 1000 : g.over === "lost" ? -1000 : 0;
    score += u.hp + 0.4 * u.shield - (u.hp <= 0 ? 60 : 0) + 8 * u.berries;
    for (const a of alive(g, "heroes")) if (a.id !== id) score += 0.6 * a.hp;
    for (const m of alive(g, "foes")) score -= m.hp + 14 - Math.min(m.hp, m.burn * RULES.burn) - (m.stun > 0 ? 12 : 0) + 1.5 * dist(m.pos, u.pos);
    for (const k of u.skills) score -= 0.8 * (u.cds[k.id] ?? 0);
    return score;
  };
  const add = (steps: Step[]) => { const g = after(f, id, steps); found.push({ steps, g, score: value(g) }); return g; };
  const more = (steps: Step[], g: Fight) => {
    const u = g.units.find((x) => x.id === id)!;
    if (g.over || u.hp <= 0) return;
    if (u.ap >= 3) for (const c of casts(g, u)) more([...steps, c], add([...steps, c]));
    if (u.ap >= BERRY_AP && u.berries > 0 && u.max - u.hp >= 18) more([...steps, { type: "berry" }], add([...steps, { type: "berry" }]));
    // Avec les PA qui restent, s'écarter d'un pas.
    if (steps.some((x) => x.type !== "move")) {
      const back = stops(g, u).filter((c) => c.cost > 0).sort((a, b) => near(g, b.pos) - near(g, a.pos))[0];
      if (back) add([...steps, { type: "move", to: back.pos }]);
    }
  };
  more([], f);
  const danger = f.units.flatMap((m) => (m.hp > 0 && m.plan ? m.plan.cells : []));
  const cells = stops(f, me).filter((c) => c.cost > 0).map((c) => {
    const u = { ...me, pos: c.pos, ap: AP - c.cost };
    return { ...c, rank: 2 * casts(f, u).length - 0.5 * c.cost - (danger.some((d) => same(d, c.pos)) ? 3 : 0) - 0.2 * near(f, c.pos) };
  }).sort((a, b) => b.rank - a.rank).slice(0, 9);
  for (const c of cells) more([{ type: "move", to: c.pos }], add([{ type: "move", to: c.pos }]));
  const best = found.sort((a, b) => b.score - a.score).slice(0, 14).map((x) => { if (!x.g.over) playFoes(x.g); return { steps: x.steps, score: value(x.g) }; }).sort((a, b) => b.score - a.score)[0];
  return best?.steps ?? [];
}
/** Tire de loin, puis recule avec ce qu'il lui reste : le « kite and run » d'aujourd'hui. */
export function runner(f: Fight, id: string): Step[] {
  const u = f.units.find((x) => x.id === id)!, basic = u.skills[0]!;
  const from = stops(f, u).filter((c) => c.cost <= AP - basic.ap && alive(f, "foes").some((m) => dist(m.pos, c.pos) <= basic.range && sees(f, c.pos, m.pos)))
    .sort((a, b) => near(f, b.pos) - near(f, a.pos) || a.cost - b.cost)[0];
  const go = (spot: Pos): Step[] => (same(spot, u.pos) ? [] : [{ type: "move", to: { ...spot } }]);
  if (!from) return go(stops(f, u).sort((a, b) => near(f, a.pos) - near(f, b.pos))[0]!.pos);
  const prey = alive(f, "foes").filter((m) => dist(m.pos, from.pos) <= basic.range && sees(f, from.pos, m.pos)).sort((a, b) => a.hp - b.hp)[0]!;
  const steps: Step[] = [...go(from.pos), { type: "skill", skill: basic.id, target: { ...prey.pos }, who: prey.id }];
  const g = after(f, id, steps), v = g.units.find((x) => x.id === id)!;
  const back = stops(g, v).sort((a, b) => near(g, b.pos) - near(g, a.pos))[0];
  return back && back.cost > 0 ? [...steps, { type: "move", to: back.pos }] : steps;
}
/** Attaque au hasard tant qu'il peut, avance sinon. */
export function wild(f: Fight, id: string): Step[] {
  const steps: Step[] = [];
  for (let i = 0, g = f; i < 4; i++) {
    const u = g.units.find((x) => x.id === id)!, all = casts(g, u);
    if (all.length) steps.push(all[(f.rng >>> (5 + i)) % all.length]!);
    else {
      const c = stops(g, u).filter((x) => x.cost > 0 && x.cost <= 3).sort((a, b) => near(g, a.pos) - near(g, b.pos))[0];
      if (steps.length || !c) break;
      steps.push({ type: "move", to: c.pos });
    }
    g = after(f, id, steps);
    if (g.over) break;
  }
  return steps;
}
export type Bot = (f: Fight, id: string) => Step[];
export function simulate(fight: string, team: string[], seed: number, bot: Bot, mode: Mode = "together"): Fight {
  const f = start(fight, team, seed);
  while (mode === "turns" && !f.over && f.round <= 60) botTurn(f, bot);
  while (!f.over && f.round <= 60) {
    // Choix simultanés : chacun décide sans connaître celui des autres.
    playHeroes(f, alive(f, "heroes").map((u) => ({ id: u.id, steps: bot(f, u.id) })));
    if (!f.over) playFoes(f);
  }
  return f;
}

// ---------- Échanges avec le salon en ligne ----------

export const ESSAI_ROOM = "essai", ESSAI_MAX = 4, CHOOSE_MS = 10_000, TURN_MS = 15_000;
export type Lobby = { code: string; fight: string; mode: Mode; playing: boolean; players: { id: string; name: string; hero: string; online: boolean }[] };
/** Un tour joué. `before` : la situation de départ, pour rejouer les deux moitiés dans l'ordre. */
export type Played = { before: Fight; heroes: Event[]; mid: Fight; foes: Event[]; after: Fight };
export type Started = { fight: Fight; fightId: string; mode: Mode; /** Créature de chaque joueur : identifiant de session → identifiant dans le combat. */ units: Record<string, string> };
/** Tour par défaut quand le temps est écoulé : l'attaque de base, si un ennemi est à portée. */
export function fallback(f: Fight, id: string): Step[] {
  const u = f.units.find((x) => x.id === id);
  const prey = u && alive(f, "foes").filter((m) => canCast(f, u, u.skills[0]!, m.pos)).sort((a, b) => a.hp - b.hp)[0];
  return u && prey ? [{ type: "skill", skill: u.skills[0]!.id, target: { ...prey.pos }, who: prey.id }] : [];
}
/** Joue un tour entier sur `f` et garde ce qu'il faut pour le montrer. Le tirage au sort reste secret. */
export function playRound(f: Fight, orders: Order[]): Played {
  const before = shown(f), heroes = playHeroes(f, orders), mid = shown(f), foes = f.over ? [] : playFoes(f);
  return { before, heroes, mid, foes, after: shown(f) };
}
