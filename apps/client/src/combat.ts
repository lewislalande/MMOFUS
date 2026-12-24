import { loadContent } from "@mmo/content";
import { applyOutcome, characterStats, combatOutcomes, createCharacter, creatureSpells, eatBerry, Fight, healAtCenter, repairCharacter, validSpells } from "@mmo/game-core";
import type { Character, CombatEvent } from "@mmo/game-core";
import type { FightOutcome } from "@mmo/protocol";
import { spellCards, toggleSpell } from "./cards.ts";
import { FightUi } from "./fight-ui.ts";
import { spriteUrl } from "./sprites.ts";

/** Entraînement solo : tout se passe dans le navigateur, sans serveur. */
const content = loadContent();
const { rules } = content;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVE = "mmo-combat-v1";
const ME = "joueur";
type Save = { selected: string; heroes: Record<string, Character> };

const fresh = (): Save => ({
  selected: "cendrel",
  heroes: Object.fromEntries(Object.values(content.creatures).map((c) =>
    [c.id, createCharacter(content, { id: ME, name: c.name, creature: c.id })])),
});

/** À l'entraînement, tout est automatique : points en Puissance, sorts débloqués à leur niveau et équipés s'il reste une place. */
function train(h: Character) {
  h.stats.power = (h.level - 1) * rules.statPointsPerLevel;
  for (const { id, level } of creatureSpells(content, h.creature)) {
    if (level > h.level || h.known.includes(id)) continue;
    h.known.push(id);
    if (h.spells.length < rules.equippedSpells) h.spells.push(id);
  }
}

/** Une sauvegarde abîmée ou d'une ancienne version est ignorée plutôt que de bloquer le jeu. */
function cleanSave(raw: unknown): Save {
  const save = fresh();
  const input = raw as Partial<Save> | null;
  if (!input || typeof input !== "object" || !input.heroes) return save;
  for (const id of Object.keys(save.heroes)) {
    const c = input.heroes[id];
    if (!c || !Array.isArray(c.spells) || !validSpells(c.spells, content)) continue;
    if (![c.level, c.xp, c.hp, c.berries].every((n) => Number.isInteger(n) && n >= 0)) continue;
    const hero = save.heroes[id]!;
    Object.assign(hero, { level: Math.min(Math.max(1, c.level), rules.maxLevel), xp: c.xp, berries: Math.min(c.berries, rules.berryMax), spells: [...c.spells] });
    // Les sorts d'une ancienne version du jeu laissent leur place à ceux de la créature.
    hero.known = creatureSpells(content, id).filter((s) => s.level <= hero.level).map((s) => s.id);
    repairCharacter(hero, content);
    train(hero);
    hero.hp = Math.min(Math.max(1, c.hp), characterStats(hero, content).maxHp);
  }
  if (input.selected && Object.hasOwn(save.heroes, input.selected)) save.selected = input.selected;
  return save;
}

let save = fresh();
let fight: Fight | null = null;
const hero = () => save.heroes[save.selected]!;
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* navigation privée : la partie continue sans sauvegarde */ } };

const ui = new FightUi(content, (command) => {
  if (!fight) return;
  const early = command.type === "leave" && fight.state.phase === "preparation";
  const result = fight.command(ME, command, performance.now());
  if (early) { fight = null; ui.close(); } else if (result.ok) show(result.events, false); else ui.refused(result.reason);
});
ui.onClose = () => { $("camp").hidden = false; drawCamp(); scrollTo(0, 0); };

function show(events: CombatEvent[], first: boolean) {
  if (!fight) return;
  const { arena, rng: _, ...rest } = fight.state;
  const update = { fresh: first, tutorial: false, you: ME, state: structuredClone({ ...rest, arena: arena.id }), events, remainingMs: fight.deadline - performance.now() };
  if (fight.state.phase !== "ended") return ui.receive(update);
  const o = combatOutcomes(fight.state, content).find((x) => x.id === ME)!;
  const c = hero(), level = c.level;
  applyOutcome(c, o, content);
  train(c);
  store();
  fight = null;
  const outcome: FightOutcome = { won: o.won, xp: o.xp, coins: 0, hp: c.hp, berry: o.berry, loot: [], level: c.level, levelUp: c.level > level };
  ui.receive({ ...update, outcome });
}
setInterval(() => { const events = fight?.update(performance.now()); if (events) show(events, false); }, 200);

function begin(encounter: string) {
  if (fight) return;
  fight = new Fight(content, encounter, crypto.getRandomValues(new Uint32Array(1))[0]!, performance.now());
  if (!fight.join(hero()).ok) { fight = null; return; }
  $("camp").hidden = true;
  show([], true);
}

function drawCamp() {
  const c = hero();
  const stats = characterStats(c, content);
  $("heroes").innerHTML = Object.values(content.creatures).map((x) => {
    const h = save.heroes[x.id]!;
    const s = characterStats(h, content);
    return `<button class="hero ${x.element}" id="hero-${x.id}" data-hero="${x.id}" aria-pressed="${x.id === save.selected}"><img src="${spriteUrl(x.id)}" alt=""><b>${x.name}</b>
      <span><span class="tag">${content.elements[x.element]!.name}</span></span><small>Niveau ${h.level}, ${s.maxHp} PV<br>Puissance ${s.power}, initiative ${s.initiative}</small></button>`;
  }).join("");
  $("hp").textContent = `${c.name} : ${c.hp} / ${stats.maxHp} PV`;
  $("xp").textContent = c.level >= rules.maxLevel ? "Niveau maximum" : `${c.xp} / ${rules.xpPerLevel * c.level} XP`;
  $("hpbar").style.width = `${(100 * c.hp) / stats.maxHp}%`;
  const full = c.hp >= stats.maxHp;
  const berry = $<HTMLButtonElement>("berry");
  berry.textContent = `Baie : +${rules.berryHeal} PV (${c.berries})`;
  berry.disabled = full || c.berries === 0;
  $<HTMLButtonElement>("center").disabled = full;
  $("spelltitle").textContent = `Tes sorts : ${c.spells.length} sur ${rules.equippedSpells}`;
  $("spells").innerHTML = spellCards(c, content);
  $("foes").innerHTML = Object.values(content.encounters).filter((e) => !e.quest).map((e) => {
    const xp = e.monsters.reduce((t, m) => t + content.monsters[m]!.xp, 0) * (1 + rules.monsterXpPerLevel * (e.level - 1));
    const types = [...new Set(e.monsters.map((m) => content.elements[content.monsters[m]!.element]!.name))].join(", ");
    return `<button class="card foe" id="foe-${e.id}" data-foe="${e.id}" ${c.spells.length ? "" : "disabled"}><span class="row"><b>${e.name}</b><span class="lv ${e.difficulty}">${e.difficulty}</span></span>
      <div>${e.monsters.map((m) => `<img src="${spriteUrl(m)}" alt="${content.monsters[m]!.name}">`).join("")}</div>
      <small>${e.monsters.length} monstre${e.monsters.length > 1 ? "s" : ""}, niveau ${e.level}, ${Math.floor(xp)} XP<br>${types}</small></button>`;
  }).join("");
}

$("camp").addEventListener("click", (event) => {
  const b = (event.target as Element).closest("button");
  if (!b) return;
  const c = hero();
  if (b.dataset.hero) save.selected = b.dataset.hero;
  else if (b.dataset.spell) c.spells = toggleSpell(c.spells, b.dataset.spell, content);
  else if (b.id === "berry") eatBerry(c, content);
  else if (b.id === "center") healAtCenter(c, content);
  else if (b.dataset.foe) return begin(b.dataset.foe);
  const id = b.id;
  drawCamp();
  $(id)?.focus({ preventScroll: true });
  if (hero().spells.length) store();
});

type Snapshot = { save: Save };
function start(data?: Partial<Snapshot>) {
  let raw: unknown = data?.save ?? null;
  if (!raw) try { raw = JSON.parse(localStorage.getItem(SAVE) ?? "null"); } catch { raw = null; }
  save = cleanSave(raw);
  drawCamp();
}
type Hot = { snapshot?: (f: () => Snapshot) => void; ready?: (f: (d?: Partial<Snapshot>) => void) => void; data?: Partial<Snapshot> };
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
hot?.snapshot?.(() => ({ save }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
