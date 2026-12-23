import { loadContent } from "@mmo/content";
import {
  act, activeUnits, affectedCells, applyOutcome, castRefusal, characterStats, choosePlacement, chooseMonsterAction, combatOutcomes,
  createCharacter, createCombat, currentUnit, eatBerry, findUnit, healAtCenter, joinCombat, leaveCombat, posKey, previewCast,
  reachable, samePos, setReady, startCombat, unitAt, validSpells,
} from "@mmo/game-core";
import type { Character, CombatEvent, CombatState, Pos, Result, Unit } from "@mmo/game-core";
import { startBoard } from "./board.ts";
import type { Board, Overlay, Tint } from "./board.ts";
import { spriteUrl } from "./sprites.ts";
import { describeEvent, describeSpell, rangeText, REFUSALS } from "./text.ts";

const content = loadContent();
const { rules } = content;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const monsterSpells = new Set(Object.values(content.monsters).flatMap((m) => m.spells));
const SPELLS = Object.values(content.spells).filter((s) => !monsterSpells.has(s.id));
const SAVE = "mmo-combat-v1";
const ME = "joueur";

type Save = { selected: string; heroes: Record<string, Character> };
type Snapshot = { save: Save; combat: CombatState | null };

const defaults: Record<string, string[]> = {
  cendrel: ["tison", "brasier", "ressac", "rempart"], ondil: ["ressac", "source-vive", "ronces", "eclat-silex"],
};
const fresh = (): Save => ({
  selected: "cendrel",
  heroes: Object.fromEntries(Object.values(content.creatures).map((c) =>
    [c.id, createCharacter(content, { id: ME, name: c.name, creature: c.id, spells: defaults[c.id] ?? SPELLS.slice(0, 4).map((s) => s.id) })])),
});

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
    hero.hp = Math.min(Math.max(1, c.hp), characterStats(hero, content).maxHp);
  }
  if (input.selected && Object.hasOwn(save.heroes, input.selected)) save.selected = input.selected;
  return save;
}

let save = fresh();
let combat: CombatState | null = null;
let board: Board | null = null;
let busy = false;
let spell: string | null = null;
let hover: Pos | null = null;
let deadline = 0;
let notice = "";
const hero = () => save.heroes[save.selected]!;
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* navigation privée : la partie continue sans sauvegarde */ } };

// ---------- Préparation du personnage ----------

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
  $("spells").innerHTML = SPELLS.map((s) => {
    const on = c.spells.includes(s.id);
    return `<button class="spell ${s.element}" id="spell-${s.id}" data-spell="${s.id}" aria-pressed="${on}" ${!on && c.spells.length >= rules.equippedSpells ? "disabled" : ""}>
      <span class="row"><b>${s.name}</b><span class="tag">${content.elements[s.element]!.name}</span></span>
      <small>${s.ap} PA, ${rangeText(s)}</small><small>${describeSpell(s, content)}</small></button>`;
  }).join("");
  $("foes").innerHTML = Object.values(content.encounters).map((e) => {
    const xp = e.monsters.reduce((t, m) => t + content.monsters[m]!.xp, 0) * (1 + rules.monsterXpPerLevel * (e.level - 1));
    const types = [...new Set(e.monsters.map((m) => content.elements[content.monsters[m]!.element]!.name))].join(", ");
    return `<button class="foe" id="foe-${e.id}" data-foe="${e.id}" ${c.spells.length ? "" : "disabled"}><span class="row"><b>${e.name}</b><span class="lv ${e.difficulty}">${e.difficulty}</span></span>
      <div>${e.monsters.map((m) => `<img src="${spriteUrl(m)}" alt="${content.monsters[m]!.name}">`).join("")}</div>
      <small>${e.monsters.length} monstre${e.monsters.length > 1 ? "s" : ""}, niveau ${e.level}, ${Math.floor(xp)} XP<br>${types}</small></button>`;
  }).join("");
}

$("camp").addEventListener("click", (event) => {
  const b = (event.target as Element).closest("button");
  if (!b) return;
  const c = hero();
  if (b.dataset.hero) save.selected = b.dataset.hero;
  else if (b.dataset.spell) {
    const id = b.dataset.spell;
    if (c.spells.includes(id)) c.spells = c.spells.filter((s) => s !== id);
    else if (c.spells.length < rules.equippedSpells) c.spells.push(id);
  } else if (b.id === "berry") eatBerry(c, content);
  else if (b.id === "center") healAtCenter(c, content);
  else if (b.dataset.foe) return void beginCombat(b.dataset.foe);
  const id = b.id;
  drawCamp();
  $(id)?.focus({ preventScroll: true });
  if (hero().spells.length) store();
});

// ---------- Combat ----------

async function beginCombat(encounterId: string) {
  if (busy || combat) return;
  const e = content.encounters[encounterId]!;
  const s = createCombat(content, { arena: e.arena, monsters: e.monsters, level: e.level, seed: crypto.getRandomValues(new Uint32Array(1))[0]! });
  if (!joinCombat(s, content, hero()).ok) return;
  await openCombat(s);
}

async function openCombat(s: CombatState) {
  combat = s;
  spell = hover = null;
  notice = "";
  $("camp").hidden = true;
  $("fight").hidden = false;
  $<HTMLDetailsElement>("side").open = innerWidth >= 1000;
  $("log").replaceChildren();
  scrollTo(0, 0);
  busy = true;
  refresh();
  board ??= await startBoard($("board"), content);
  board.onHover = (p) => { if (p && hover && samePos(p, hover)) return; hover = p; notice = ""; refresh(); };
  board.onTap = tap;
  board.show(s);
  busy = false;
  restartClock();
  $("board").focus({ preventScroll: true });
  if (s.phase === "active" && currentUnit(s)?.side === "monsters") await monsters();
  refresh();
}

const restartClock = () => { deadline = performance.now() + 1000 * (combat?.phase === "preparation" ? rules.prepSeconds : rules.turnSeconds); };
const myTurn = () => !busy && combat?.phase === "active" && currentUnit(combat)?.id === ME;
const preparing = () => !busy && combat?.phase === "preparation";

/** Montre les conséquences d'une action, puis laisse jouer les monstres. */
async function perform(result: Result) {
  if (!combat || busy) return;
  if (!result.ok) { notice = REFUSALS[result.reason] ?? "Action impossible."; return refresh(); }
  busy = true;
  notice = "";
  await playEvents(result.events);
  await monsters();
  busy = false;
  if (result.events.some((e) => e.type === "turnStarted")) { restartClock(); spell = null; }
  if (combat.phase === "ended") return finish();
  if (result.events.some((e) => e.type === "cast")) spell = null;
  refresh();
}

async function playEvents(events: CombatEvent[]) {
  refresh();
  for (const e of events) {
    const line = describeEvent(e, combat!, content);
    if (line) {
      const li = document.createElement("li");
      li.textContent = line;
      if (e.type === "turnStarted") li.className = "t";
      $("log").append(li);
      $("log").scrollTop = $("log").scrollHeight;
    }
    await board!.play(e);
  }
  board!.sync(combat!);
  refresh();
}

async function monsters() {
  const s = combat!;
  while (s.phase === "active" && currentUnit(s)?.side === "monsters") {
    const r = act(s, content, currentUnit(s)!.id, chooseMonsterAction(s, content));
    if (!r.ok) throw new Error(`Action de monstre refusée : ${r.reason}`);
    await playEvents(r.events);
    await board!.wait(140);
  }
}

function finish() {
  const outcome = combatOutcomes(combat!, content).find((o) => o.id === ME)!;
  const c = hero();
  const level = c.level;
  applyOutcome(c, outcome, content);
  store();
  $<HTMLImageElement>("endimg").src = spriteUrl(c.creature);
  $("endtitle").textContent = outcome.won ? "Victoire !" : "Défaite";
  $("endtext").textContent = outcome.won
    ? `+${outcome.xp} XP. Il te reste ${outcome.hp} PV.${c.level > level ? ` ${c.name} passe au niveau ${c.level} !` : ""}${outcome.berry ? " Tu trouves une baie de soin." : ""}`
    : `${c.name} se réveille au centre de soin avec tous ses PV. Rien n'est perdu.`;
  combat = null;
  $<HTMLDialogElement>("end").showModal();
}
$("end").addEventListener("close", () => { $("fight").hidden = true; $("camp").hidden = false; drawCamp(); scrollTo(0, 0); });
$("endok").addEventListener("click", () => $<HTMLDialogElement>("end").close());

function tap(p: Pos, touch: boolean) {
  if (!combat || busy) return;
  // Au doigt, un premier appui montre l'aperçu et un second valide.
  if (touch && combat.phase === "active" && !(hover && samePos(hover, p))) { hover = p; notice = ""; return refresh(); }
  hover = p;
  confirm(p);
}

function confirm(p: Pos) {
  if (preparing()) {
    const r = choosePlacement(combat!, ME, p);
    notice = r.ok ? "" : REFUSALS[r.reason] ?? "";
    if (r.ok) board!.sync(combat!);
    return refresh();
  }
  if (!myTurn()) return;
  if (spell) return void perform(act(combat!, content, ME, { type: "cast", spell, target: p }));
  if (unitAt(combat!, p)) return refresh();
  void perform(act(combat!, content, ME, { type: "move", to: p }));
}

function next() {
  if (preparing()) void perform(setReady(combat!, content, ME, true));
  else if (myTurn()) void perform(act(combat!, content, ME, { type: "endTurn" }));
}
function pick(id: string | undefined) {
  if (!id || !myTurn()) return;
  spell = spell === id ? null : id;
  notice = "";
  refresh();
}

// ---------- Affichage du combat ----------

function overlay(): Overlay {
  const o: Overlay = { cells: [], path: [], area: [], cursor: hover, labels: [] };
  const s = combat;
  const me = s && findUnit(s, ME);
  if (!s || !me || busy) return { ...o, cursor: null };
  if (s.phase === "preparation") {
    o.cells = s.arena.playerStarts.map((pos) => ({ pos, color: 0xffd35c, alpha: 0.75 }));
  } else if (myTurn() && spell) {
    const def = content.spells[spell]!;
    s.arena.tiles.forEach((row, y) => row.forEach((_, x) => {
      const why = castRefusal(s, content, me, spell!, { x, y });
      if (why === null || why === "no-target") o.cells.push({ pos: { x, y }, color: 0xff6a3d, alpha: why ? 0.42 : 0.85 } satisfies Tint);
      else if (why === "no-line-of-sight") o.cells.push({ pos: { x, y }, color: 0x2a3b57, alpha: 0.32 });
    }));
    const preview = hover && previewCast(s, content, ME, spell, hover);
    if (hover && preview) {
      o.area = affectedCells(def, hover).filter((p) => s.arena.tiles[p.y]?.[p.x] === "floor");
      o.labels = preview.map((p) => {
        const span = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);
        if (p.damageMax) return { unit: p.unit, text: p.knockout === "yes" ? "K.-O." : `${span(p.damageMin, p.damageMax)}${p.knockout === "maybe" ? " K.-O. ?" : ""}`, color: "#ffb3a6" };
        if (p.healMax) return { unit: p.unit, text: `+${span(p.healMin, p.healMax)}`, color: "#a6f08c" };
        return { unit: p.unit, text: p.shield ? `Bouclier ${p.shield}` : "Bloqué", color: "#f3e6cd" };
      });
    }
  } else if (myTurn()) {
    const steps = reachable(s.arena, me.pos, activeUnits(s).filter((u) => u !== me).map((u) => u.pos), me.mp);
    for (const path of steps.values()) if (path.length) o.cells.push({ pos: path.at(-1)!, color: 0x3aa7e8, alpha: 0.6 });
    o.path = (hover && steps.get(posKey(hover))) || [];
  }
  return o;
}

function infoText(): string {
  const s = combat;
  if (!s) return "";
  if (notice) return notice;
  const target = hover && unitAt(s, hover);
  if (busy) return s.phase === "active" ? `${currentUnit(s)?.name ?? ""} joue…` : "Installation du combat…";
  if (target && target.id !== ME && !spell) return describeUnit(target);
  if (s.phase === "preparation") return "Choisis ta case de départ parmi les cases jaunes, puis lance le combat.";
  if (spell) { const d = content.spells[spell]!; return `${d.name} : ${d.ap} PA, ${rangeText(d)}, ${describeSpell(d, content)}.`; }
  return findUnit(s, ME)!.mp > 0 ? "Case bleue pour te déplacer, ou choisis un sort." : "Choisis un sort ou termine ton tour.";
}
function describeUnit(u: Unit): string {
  const weak = Object.values(content.elements).find((e) => e.beats.includes(u.element));
  const m = u.monsterId ? content.monsters[u.monsterId]! : null;
  const reach = m ? ` ${u.maxMp} PM. ${m.spells.map((id) => { const x = content.spells[id]!; return `${x.name} (${rangeText(x)})`; }).join(", ")}.` : "";
  return `${u.name} (${content.elements[u.element]!.name}) : ${u.hp} / ${u.maxHp} PV. Faible contre ${weak?.name ?? "rien"}.${reach}`;
}

function refresh() {
  const s = combat;
  if (!s) return;
  const me = findUnit(s, ME)!;
  const list = s.order.length ? s.order.map((id) => findUnit(s, id)!).filter((u) => u.hp > 0 && !u.left) : activeUnits(s);
  const current = currentUnit(s)?.id;
  $("order").innerHTML = list.map((u) => `<div class="chip ${u.side === "monsters" ? "foe-side" : ""} ${u.id === current ? "on" : ""}" title="${u.name}">
    <img src="${spriteUrl(u.monsterId ?? hero().creature)}" alt="${u.name}, ${u.hp} PV"><div class="bar"><i style="width:${(100 * u.hp) / u.maxHp}%"></i></div></div>`).join("") + `<span id="clock" class="num"></span>`;
  $("stats").innerHTML = `<span class="num">${me.hp} / ${me.maxHp} PV${me.shield ? ` + ${me.shield}` : ""}</span><span class="num pa">${me.ap} PA</span><span class="num pm">${me.mp} PM</span>`;
  $("info").textContent = infoText();
  const mine = myTurn();
  const focused = document.activeElement?.id;
  $("bar").innerHTML = me.spells.map((id, i) => {
    const d = content.spells[id]!;
    const why = castRefusal(s, content, me, id, me.pos);
    const off = !mine || why === "not-enough-ap" || why === "cast-limit" || why === "cooldown";
    return `<button class="cast ${d.element}" id="cast-${i}" data-cast="${id}" aria-pressed="${spell === id}" title="${describeSpell(d, content)}" ${off ? "disabled" : ""}>${d.name}<small>${d.ap} PA (${i + 1})</small></button>`;
  }).join("") + `<button id="next" class="go" ${mine || preparing() ? "" : "disabled"}>${s.phase === "preparation" ? "Je suis prêt" : "Fin du tour"}</button>`;
  if (focused && /^(cast-|next)/.test(focused)) $(focused)?.focus({ preventScroll: true });
  board?.draw(overlay());
  tick();
}

function tick() {
  const clock = document.getElementById("clock");
  if (!clock || !combat) return;
  const running = myTurn() || preparing();
  const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
  clock.textContent = running ? String(left) : "";
  clock.classList.toggle("low", left <= 5);
  if (running && left === 0) {
    if (preparing()) void perform(startCombat(combat, content));
    else next();
  }
}
setInterval(tick, 250);

$("bar").addEventListener("click", (e) => {
  const b = (e.target as Element).closest("button");
  if (b?.id === "next") next(); else pick(b?.dataset.cast);
});
$("quit").addEventListener("click", () => { if (combat && !busy) void perform(leaveCombat(combat, content, ME)); });
addEventListener("keydown", (e) => {
  if (!combat || e.ctrlKey || e.metaKey || e.altKey) return;
  const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
  if (digit) return $<HTMLButtonElement>(`cast-${Number(digit[1]) - 1}`)?.click();
  if (e.code === "Escape") { spell = null; notice = ""; return refresh(); }
  const onControl = (e.target as Element).closest?.("button, summary");
  if (e.code === "Space" && !onControl && !e.repeat) { e.preventDefault(); return next(); }
  const move = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.code];
  if (move && !onControl) {
    e.preventDefault();
    const from = hover ?? findUnit(combat, ME)!.pos;
    hover = { x: Math.min(14, Math.max(0, from.x + move[0])), y: Math.min(14, Math.max(0, from.y + move[1])) };
    notice = "";
    refresh();
  }
  if (e.code === "Enter" && !onControl && hover && !e.repeat) confirm(hover);
});

// ---------- Démarrage ----------

function start(data?: Partial<Snapshot>) {
  let raw: unknown = data?.save ?? null;
  if (!raw) try { raw = JSON.parse(localStorage.getItem(SAVE) ?? "null"); } catch { raw = null; }
  save = cleanSave(raw);
  drawCamp();
  if (data?.combat && typeof data.combat.level === "number" && data.combat.phase !== "ended") void openCombat(data.combat);
}
type Hot = { snapshot?: (f: () => Snapshot) => void; ready?: (f: (d?: Partial<Snapshot>) => void) => void; data?: Partial<Snapshot> };
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
hot?.snapshot?.(() => ({ save, combat }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
