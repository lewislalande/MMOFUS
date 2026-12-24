import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { PORT } from "@mmo/protocol";
import { spriteUrl } from "../sprites.ts";
import {
  actNow, alive, AP, at, BERRY_AP, botTurn, canAct, canCast, cellsOf, CHOOSE_MS, current, dist, ESSAI_ROOM, fallback, FIGHTS, ghost, HEROES, passTurn, playRound, power, reach, sees, SIZE, smart, spent, start, TURN_MS,
} from "@mmo/game-core/essai";
import type { Beat, Event, Fight, Lobby, Mode, Played, Pos, Skill, Started, Step, Unit } from "@mmo/game-core/essai";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const CELL = 100 / SIZE;
const COLORS: Record<string, string> = { feu: "#ff7a3c", eau: "#4fb8f0", plante: "#7ccf4f", roche: "#d0ab7c" };
const STATE = { burn: "En feu", soak: "Trempé", slow: "Ralenti" };
const memory = { get: (k: string) => { try { return localStorage.getItem(`mmofus-${k}`); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(`mmofus-${k}`, v); } catch { /* navigation privée */ } } };
let hero = "cendrel", ally: string | null = null, fightId = "facile";
/** `f` : la situation réelle. `g` : la même après les étapes déjà préparées. */
let f: Fight, g: Fight, mine = "h0", mode: Mode = "turns";
/** Sort choisi, ou null : on est alors en train de se déplacer. */
let chosen: Skill | null = null, steps: Step[] = [], sent = false, busy = true, deadline = 0, began = 0, game = 0, hover: Pos | null = null;
let room: Room | null = null, lobby: Lobby | null = null;
const queue: Played[] = [], beats: Beat[] = [];
/** Le vrai combat, en solo et chacun son tour ; `f` n'en montre que ce qui a déjà été animé. */
let real: Fight | null = null;
const me = () => f.units.find((u) => u.id === mine)!;
/** Moi, une fois mes étapes préparées faites. */
const then = () => g.units.find((u) => u.id === mine)!;
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const screen = (id: "menu" | "room" | "play") => { for (const x of ["menu", "room", "play"]) $(x).hidden = x !== id; };

// ---------- Menu et salon ----------

const heroes = (on: string) => Object.entries(HEROES).map(([id, h]) => `<button data-id="${id}" aria-pressed="${id === on}"><img src="${spriteUrl(id)}" alt="">${h.name}</button>`).join("");
const fights = (on: string | null) => FIGHTS.map((x) => `<button data-id="${x.id}" ${on === null ? "" : `aria-pressed="${x.id === on}"`}>${x.name}<small>${x.text}</small></button>`).join("");
const modes = (on: Mode) => ([["turns", "Chacun son tour", "Tu joues, puis un monstre, puis ton ami…"], ["together", "Tous en même temps", "Chacun prépare, puis tout part ensemble."]] as const).map(([id, n, d]) => `<button data-id="${id}" aria-pressed="${id === on}">${n}<small>${d}</small></button>`).join("");
function menu() {
  $("modes").innerHTML = modes(mode);
  $("hero").innerHTML = heroes(hero);
  $("ally").innerHTML = `<button data-id="" aria-pressed="${ally === null}">Personne</button>` + Object.entries(HEROES).filter(([id]) => id !== hero).map(([id, h]) => `<button data-id="${id}" aria-pressed="${id === ally}"><img src="${spriteUrl(id)}" alt="">${h.name}</button>`).join("");
  $("fights").innerHTML = fights(null);
}
const idOf = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>("[data-id]")?.dataset.id;
$("hero").addEventListener("click", (e) => { const id = idOf(e); if (!id) return; hero = id; if (ally === id) ally = null; menu(); });
$("ally").addEventListener("click", (e) => { const id = idOf(e); if (id === undefined) return; ally = id || null; menu(); });
$("modes").addEventListener("click", (e) => { const id = idOf(e); if (id) { mode = id as Mode; menu(); } });
$("fights").addEventListener("click", (e) => { const id = idOf(e); if (id) { fightId = id; solo(); } });

// La page autonome n'a pas de serveur : seul le jeu en solo y marche.
const server = location.port === "5173" ? `http://${location.hostname}:${PORT}` : location.origin;
if (import.meta.env.MODE === "seule") $("online").innerHTML = '<h2>Jouer ensemble</h2><p>Le multijoueur est sur le site : <a href="https://mmofus.onrender.com/essai.html" target="_blank" style="color:var(--gold)">mmofus.onrender.com/essai.html</a></p>';
else {
  $<HTMLInputElement>("name").value = memory.get("essai-nom") ?? memory.get("nom") ?? "";
  $<HTMLInputElement>("code").value = new URLSearchParams(location.search).get("salon") ?? "";
  const enter = async (code: string | null) => {
    const name = $<HTMLInputElement>("name").value.trim();
    if (name.length < 2) { $("oops").textContent = "Écris d'abord ton nom."; $("name").focus(); return; }
    if (code !== null && code.length !== 4) { $("oops").textContent = "Le code a 4 lettres."; return; }
    memory.set("essai-nom", name);
    $("oops").textContent = "Connexion…";
    try {
      const c = new Client(server);
      connect(code === null ? await c.create(ESSAI_ROOM, { name, hero }) : await c.joinById(code.toUpperCase(), { name, hero }));
      $("oops").textContent = "";
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      $("oops").textContent = m.startsWith("Choisis") ? m : code ? "Salon introuvable ou complet. Vérifie le code." : "Le serveur ne répond pas. Il se réveille peut-être : réessaie dans une minute.";
    }
  };
  $("create").addEventListener("click", () => void enter(null));
  $("join").addEventListener("click", () => void enter($<HTMLInputElement>("code").value.trim()));
}
function connect(r: Room) {
  room = r;
  const on = <T>(type: string, act: (m: T) => void) => r.onMessage(type, (m: T) => { if (room === r) act(m); });
  on<Lobby>("lobby", (l) => { lobby = l; drawRoom(); if ($("play").hidden) screen("room"); });
  on<Started>("started", (s) => { $<HTMLDialogElement>("end").close(); fightId = s.fightId; mode = s.mode; if (s.units[r.sessionId]) begin(s.fight, s.units[r.sessionId]!); });
  on<Played>("played", (p) => { queue.push(p); });
  on<Beat[]>("beats", (b) => { beats.push(...b); });
  on<string[]>("chosen", (ids) => { for (const u of f?.units ?? []) $(u.id)?.classList.toggle("ok", ids.includes(u.id)); });
  r.onLeave(() => { if (room === r) { goHome(); $("oops").textContent = "La connexion au salon est coupée."; } });
}
function drawRoom() {
  if (!lobby || !room) return;
  $("roomcode").textContent = lobby.code;
  $("members").innerHTML = lobby.players.map((p) => `<li><img src="${spriteUrl(p.hero)}" alt=""><b>${safe(p.name)}</b><span>${p.id === room!.sessionId ? "Toi" : p.online ? "" : "Reconnexion…"}</span></li>`).join("");
  $("roomhero").innerHTML = heroes(lobby.players.find((p) => p.id === room!.sessionId)?.hero ?? "");
  $("roommodes").innerHTML = modes(lobby.mode);
  $("roomfights").innerHTML = fights(lobby.fight);
  $<HTMLButtonElement>("begin").disabled = lobby.playing;
  $("begin").textContent = lobby.playing ? "Combat en cours, attends la fin" : "Lancer le combat";
}
$("roomhero").addEventListener("click", (e) => { const id = idOf(e); if (id) room?.send("hero", id); });
$("roommodes").addEventListener("click", (e) => { const id = idOf(e); if (id) room?.send("mode", id); });
$("roomfights").addEventListener("click", (e) => { const id = idOf(e); if (id) room?.send("fight", id); });
$("begin").addEventListener("click", () => room?.send("start"));
$("copy").addEventListener("click", async () => {
  const link = `${location.origin}/essai.html?salon=${lobby?.code}`;
  try { await navigator.clipboard.writeText(link); $("copy").textContent = "Lien copié !"; } catch { $("copy").textContent = link; }
  setTimeout(() => { $("copy").textContent = "Copier le lien"; }, 2500);
});
/** Quitte le salon et le combat, sans attendre le serveur. */
function goHome() {
  const r = room;
  room = null; lobby = null; busy = true; game++;
  void r?.leave().catch(() => {});
  $<HTMLDialogElement>("end").close();
  screen("menu");
}
$("leave").addEventListener("click", goHome);
$("quit").addEventListener("click", goHome);
$("back").addEventListener("click", () => { if (!room) return goHome(); game++; $<HTMLDialogElement>("end").close(); drawRoom(); screen("room"); });
$("again").addEventListener("click", () => { $<HTMLDialogElement>("end").close(); if (room) room.send("start"); else solo(); });
$("end").addEventListener("cancel", (e) => e.preventDefault());

function solo() {
  real = null;
  const x = start(fightId, ally ? [hero, ally] : [hero], (Math.random() * 2 ** 32) >>> 0);
  if (mode === "turns") real = x;
  begin(mode === "turns" ? structuredClone(x) : x, "h0");
}
function begin(fight: Fight, unit: string) {
  game++;
  f = fight; mine = unit; steps = []; g = f; queue.length = beats.length = 0;
  chosen = null;
  began = performance.now();
  screen("play");
  $("board").innerHTML = Array.from({ length: SIZE * SIZE }, (_, i) => {
    const x = i % SIZE, y = Math.floor(i / SIZE);
    return `<div class="cell ${(x + y) % 2 ? "alt" : ""} ${f.rocks.some((r) => same(r, { x, y })) ? "rock" : ""}" id="c${x}-${y}" style="left:${x * CELL}%;top:${y * CELL}%"></div>`;
  }).join("") + f.units.map((u) => `<div class="unit ${u.side === "heroes" ? "hero" : "foe"} ${u.brain === "boss" ? "boss" : ""} ${u.id === mine ? "me" : ""}" id="${u.id}"><img src="${spriteUrl(u.sprite)}" alt="${safe(u.name)}"><div class="hp"><i></i></div><div class="st"></div>${u.side === "heroes" && f.units.filter((x) => x.side === "heroes").length > 1 ? `<div class="nm">${u.id === mine ? "Toi" : safe(u.name)}</div>` : ""}</div>`).join("");
  for (const u of f.units) { place(u.id, u.pos); paint(u); }
  $("order").hidden = mode !== "turns";
  void (mode === "turns" ? runTurns(game) : run(game));
}

// ---------- Un tour ----------

let decide: ((s: Step[]) => void) | null = null;
async function run(id: number) {
  while (id === game && !f.over) {
    steps = []; g = f; sent = false; busy = false;
    chosen = null;
    for (const u of f.units) $(u.id).classList.remove("ok");
    deadline = performance.now() + CHOOSE_MS;
    draw();
    let p: Played | undefined;
    if (room) {
      while (id === game && !(p = queue.shift())) await wait(40);
    } else {
      const plan = me().hp > 0 ? await new Promise<Step[]>((done) => { decide = done; }) : [];
      decide = null;
      if (id !== game) return;
      // L'allié choisit sans connaître le tour du joueur.
      p = playRound(f, [{ id: mine, steps: plan }, ...alive(f, "heroes").filter((u) => u.id !== mine).map((u) => ({ id: u.id, steps: smart(f, u.id) }))]);
    }
    if (id !== game || !p) return;
    busy = true;
    document.querySelectorAll(".ghost").forEach((e) => e.remove());
    const seed = f.rng;
    f = g = p.mid;
    draw();
    await show(p.heroes, p.before, id);
    if (id === game) await show(p.foes, p.mid, id);
    if (id !== game) return;
    f = g = { ...p.after, rng: room ? 0 : (Math.imul(seed ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0 };
    for (const u of f.units) { place(u.id, u.pos); paint(u); }
  }
  await finish(id);
}
/** Chacun son tour : on montre ce qui arrive, dans l'ordre, et on joue quand c'est à soi. */
async function runTurns(id: number) {
  let turn = "";
  while (id === game && !f.over) {
    const b = beats.shift();
    if (b) {
      busy = true;
      f = g = b.before;
      draw();
      await show(b.events, b.before, id);
      if (id !== game) return;
      f = g = b.after;
      sent = false;
      for (const u of f.units) { place(u.id, u.pos); paint(u); }
      continue;
    }
    if (busy) {
      busy = false;
      const now = `${f.round}-${f.turn}`;
      if (now !== turn) { turn = now; chosen = null; deadline = performance.now() + TURN_MS; if (current(f).id === mine) pop({ x: 4, y: 4 }, "À toi !", "#ffd35c"); }
      draw();
    }
    // Solo : l'allié est joué ici.
    if (real && !real.over && current(real).id !== mine) beats.push(...botTurn(real));
    await wait(30);
  }
  await finish(id);
}
async function finish(id: number) {
  if (id !== game) return;
  busy = true;
  draw();
  await wait(350);
  if (id !== game) return;
  const end = $("end"), won = f.over === "won";
  end.querySelector("h2")!.textContent = won ? "Victoire !" : "Défaite";
  end.querySelector("p")!.textContent = `${f.round - 1} tours, ${Math.round((performance.now() - began) / 1000)} secondes.${won ? ` Il te reste ${me().hp} PV.` : ""}`;
  $("back").textContent = room ? "Salon" : "Menu";
  $<HTMLDialogElement>("end").showModal();
}
const open = () => !busy && !sent && me().hp > 0 && (mode === "together" || current(f).id === mine);
/** Le tour préparé part. */
function validate() {
  if (!open()) return;
  sent = true;
  chosen = null;
  if (mode === "turns") { if (room) room.send("end", f.round); else beats.push(passTurn(real!)); }
  else if (room) room.send("turn", { round: f.round, steps }); else decide?.(steps);
  draw();
}
/** Ajoute une étape si elle est possible, et valide tout seul quand il ne reste rien à faire. */
function plan(step: Step) {
  if (!open()) return;
  if (mode === "turns") {
    if (!canAct(f, mine, step)) return;
    chosen = null;
    // Joué tout de suite ; la suite s'affiche dès que le serveur a répondu.
    sent = true;
    const at = game, n = f;
    if (room) { room.send("act", step); setTimeout(() => { if (at === game && f === n && !busy) { sent = false; draw(); } }, 2500); }
    else {
      const b = actNow(real!, mine, step);
      if (b) { beats.push(b); if (!real!.over && spent(current(real!))) beats.push(passTurn(real!)); } else sent = false;
    }
    return draw();
  }
  const next = [...steps, step], h = ghost(f, mine, next), u = h.units.find((x) => x.id === mine)!;
  if (u.ap === then().ap) return;
  chosen = null;
  steps = next; g = h;
  if (spent(u)) return validate();
  draw();
}
setInterval(() => {
  if ($("play").hidden) return;
  // En ligne, le temps est le même pour tous.
  const bar = $("time").firstElementChild as HTMLElement, on = room !== null || $<HTMLInputElement>("chrono").checked;
  const left = busy || !on ? 1 : Math.max(0, (deadline - performance.now()) / (mode === "turns" ? TURN_MS : CHOOSE_MS));
  bar.style.transform = `scaleX(${left})`;
  $("time").style.visibility = on ? "visible" : "hidden";
  if (on && left === 0 && open()) { if (mode === "together" && !steps.length) steps = fallback(f, mine); validate(); }
}, 60);

// ---------- Préparer son tour ----------

const attack = (k: Skill, target: Pos): Step => ({ type: "skill", skill: k.id, target: { ...target }, ...(k.aim !== "around" && at(g, target) ? { who: at(g, target)!.id } : {}) });
/** Cases où ce sort peut porter, qu'il y ait quelqu'un ou non. */
function span(k: Skill, u: Unit): Pos[] {
  if (k.aim === "around") return cellsOf(k, u.pos);
  return Array.from({ length: SIZE * SIZE }, (_, i) => ({ x: i % SIZE, y: Math.floor(i / SIZE) }))
    .filter((p) => dist(p, u.pos) <= k.range && (k.aim === "ally" || !same(p, u.pos)) && !f.rocks.some((r) => same(r, p)) && sees(g, u.pos, p));
}
const drop = () => { if (chosen) { chosen = null; draw(); return true; } return false; };
function tap(p: Pos) {
  if (!open()) return;
  const u = then(), who = at(g, p);
  if (chosen) {
    const target = chosen.aim === "around" ? u.pos : p;
    // Une case de la zone suffit pour un sort autour de soi. Ailleurs, on annule : jamais de tir ni de pas par erreur.
    if (canCast(g, u, chosen, target) && (chosen.aim !== "around" || dist(p, u.pos) <= chosen.range)) plan(attack(chosen, target)); else drop();
    return;
  }
  if (!who) return plan({ type: "move", to: { ...p } });
  if (who.side === "heroes") return;
  // Sans sort choisi, cliquer un monstre lance l'attaque de base s'il est à portée.
  if (canCast(g, u, u.skills[0]!, p)) plan(attack(u.skills[0]!, p));
}
const cellOf = (e: PointerEvent): Pos => {
  const r = $("board").getBoundingClientRect();
  return { x: Math.min(SIZE - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * SIZE))), y: Math.min(SIZE - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * SIZE))) };
};
$("board").addEventListener("pointerup", (e) => { if (e.button === 0) tap(cellOf(e)); });
// Clic droit : annuler le sort choisi.
$("board").addEventListener("contextmenu", (e) => { e.preventDefault(); drop(); });
$("board").addEventListener("pointermove", (e) => { const p = cellOf(e); if (!hover || !same(p, hover)) { hover = p; if (!busy) draw(); } });
$("board").addEventListener("pointerleave", () => { hover = null; if (!busy) draw(); });
function press(i: number) {
  if (!open()) return;
  if (i === 4) return plan({ type: "berry" });
  const u = then(), k = u.skills[i];
  if (!k || (u.cds[k.id] ?? 0) > 0 || u.ap < k.ap) return;
  // Un second appui range le sort. Rien ne part avant d'avoir cliqué une cible.
  chosen = chosen?.id === k.id ? null : k;
  draw();
}
const undo = () => { if (drop()) return; if (open() && steps.length) { steps = steps.slice(0, -1); g = steps.length ? ghost(f, mine, steps) : f; draw(); } };
$("bar").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-i]"); if (b) press(Number(b.dataset.i)); });
$("undo").addEventListener("click", undo);
$("valid").addEventListener("click", validate);
addEventListener("keydown", (e) => {
  if ($("play").hidden || $<HTMLDialogElement>("end").open || e.repeat) return;
  const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
  if (n) press(Number(n[1]) - 1);
  if (e.code === "Escape" || e.code === "Backspace") undo();
  if ((e.code === "Space" || e.code === "Enter") && !(e.target as Element).closest("button,input")) { e.preventDefault(); validate(); }
});

// ---------- Affichage ----------

function draw() {
  const u = then(), can = open(), moves = can ? reach(g, u) : null, red = f.units.flatMap((m) => (m.hp > 0 && m.plan ? m.plan.cells : []));
  const k = can ? chosen : null, far = new Set(k ? span(k, u).map((p) => `${p.x},${p.y}`) : []);
  const zone = k && hover && (k.aim === "around" ? far.has(`${hover.x},${hover.y}`) : canCast(g, u, k, hover)) ? cellsOf(k, k.aim === "around" ? u.pos : hover) : [];
  $("board").classList.toggle("casting", k !== null);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const p = { x, y }, c = $(`c${x}-${y}`).classList, who = at(g, p);
    c.toggle("move", !k && !!moves?.has(`${x},${y}`) && !who);
    c.toggle("span", far.has(`${x},${y}`));
    c.toggle("aim", can && !!who && (k ? (k.aim === "around" ? who.side === "foes" && far.has(`${x},${y}`) : who.side === (k.aim === "ally" ? "heroes" : "foes") && canCast(g, u, k, p)) : who.side === "foes" && canCast(g, u, u.skills[0]!, p)));
    c.toggle("red", red.some((r) => same(r, p)));
    c.toggle("over", zone.some((z) => same(z, p)) || (can && !!hover && same(hover, p)));
  }
  // Ombre là où chacun sera si le tour préparé se passe comme prévu.
  document.querySelectorAll(".ghost").forEach((e) => e.remove());
  if (!busy) for (const v of g.units) {
    const now = f.units.find((x) => x.id === v.id)!;
    if (v.hp <= 0 || same(now.pos, v.pos)) continue;
    const e = document.createElement("div");
    e.className = `unit ghost ${v.side === "foes" ? "foe" : ""} ${v.brain === "boss" ? "boss" : ""}`;
    e.innerHTML = `<img src="${spriteUrl(v.sprite)}" alt="">`;
    e.style.transform = `translate(${v.pos.x * 100}%,${v.pos.y * 100}%)`;
    e.style.zIndex = "9";
    $("board").append(e);
  }
  if (mode === "turns") $("order").innerHTML = f.order.map((id) => f.units.find((x) => x.id === id)!).filter((x) => x.hp > 0).map((x) => `<span class="${x.side} ${x.id === current(f).id ? "on" : ""}" title="${safe(x.name)}"><img src="${spriteUrl(x.sprite)}" alt="${safe(x.name)}">${x.id === mine ? "Toi" : ""}</span>`).join("");
  $("legend").innerHTML = k ? `<i class="l-span"></i>Portée de ${k.name}<i class="l-aim"></i>Cible possible` : '<i class="l-move"></i>Déplacement, 1 PA par case<i class="l-aim"></i>Attaque de base possible';
  if (!can) $("legend").innerHTML = "";
  $("round").textContent = `Tour ${f.round}${f.round > 9 ? " : ils s'énervent !" : ""}`;
  $("round").classList.toggle("hot", f.round > 9);
  const hot = (k: Skill) => k.combo !== undefined && alive(g, "foes").some((m) => m[k.combo!.on] > 0 && canCast(g, u, k, k.aim === "around" ? u.pos : m.pos) && (k.aim !== "around" || dist(m.pos, u.pos) <= k.range));
  $("bar").innerHTML = u.skills.map((k, i) => {
    const cd = u.cds[k.id] ?? 0;
    return `<button data-i="${i}" style="--e:${COLORS[u.element]}" class="${can && cd === 0 && hot(k) ? "ready" : ""}" aria-pressed="${k.id === chosen?.id}" title="${k.text}" ${!can || cd > 0 || u.ap < k.ap ? "disabled" : ""}>${k.name}<small>${cd > 0 ? `Dans ${cd} tour${cd > 1 ? "s" : ""}` : `${k.ap} PA${hot(k) ? ", bonus !" : ` (${i + 1})`}`}</small></button>`;
  }).join("") + `<button data-i="4" ${!can || u.berries === 0 || u.hp >= u.max || u.ap < BERRY_AP ? "disabled" : ""}>Baie × ${u.berries}<small>${BERRY_AP} PA (5)</small></button>`;
  $("aps").innerHTML = Array.from({ length: AP }, (_, i) => `<i class="${i < u.ap ? "" : "off"}"></i>`).join("");
  $("steps").textContent = busy ? "" : mode === "turns" && !can ? (current(f).id === mine ? "" : `Au tour de ${current(f).name}`) : sent ? (room ? "En attente des autres…" : "") : steps.length ? steps.map((x) => (x.type === "move" ? "Pas" : x.type === "berry" ? "Baie" : u.skills.find((k) => k.id === x.skill)!.name)).join(", ") : `${u.ap} PA à dépenser`;
  $<HTMLButtonElement>("undo").disabled = !can || (steps.length === 0 && !chosen);
  $<HTMLButtonElement>("valid").disabled = !can;
  $("steps").hidden = chosen !== null;
  $("undo").textContent = "Annuler";
  $("undo").hidden = mode === "turns" && !chosen;
  $("valid").textContent = mode === "turns" ? "Fin du tour" : steps.length ? "Valider" : "Passer";
  if (!busy) tip(u, red, can);
}
function tip(u: Unit, red: Pos[], can: boolean) {
  const t = $("tip"), who = hover && at(g, hover), real = who && f.units.find((x) => x.id === who.id)!;
  if (me().hp <= 0) t.textContent = "Tu es K.-O. Tes alliés continuent.";
  else if (who && real && who.side === "foes") {
    const k = chosen ?? u.skills[0]!, ok = can && canCast(g, u, k, k.aim === "around" ? u.pos : who.pos) && (k.aim !== "around" || dist(who.pos, u.pos) <= k.range);
    const states = [...(["burn", "soak", "slow"] as const).filter((x) => who[x] > 0).map((x) => STATE[x]), ...(who.rage ? ["En colère : il frappe aussi juste après ses attaques rouges"] : [])];
    t.textContent = `${who.name}, ${real.hp} / ${real.max} PV${states.length ? ` (${states.join(", ")})` : ""}. ${ok ? `${k.name} : environ ${Math.round(power(g, u, who, k))} dégâts.` : !can ? "" : u.ap < k.ap ? "Plus assez de PA pour frapper." : "Hors de portée ou caché : rapproche-toi."}`;
  } else if (can && chosen) t.textContent = `${chosen.name}, ${chosen.ap} PA : ${chosen.text.toLowerCase()}. ${chosen.aim === "around" ? "Clique dans la zone pour lancer." : chosen.range === 0 ? "Clique sur toi pour lancer." : "Clique une cible."} Clique ailleurs pour annuler.`;
  else if (red.some((r) => same(r, u.pos))) t.innerHTML = `<b>Attention :</b> tu es sur une case rouge, elle sera frappée ${mode === "turns" ? "au prochain tour de ce monstre" : "à la fin de ce tour"}.`;
  else {
    const cost = can && hover ? reach(g, u).get(`${hover.x},${hover.y}`)?.cost : undefined;
    t.textContent = cost ? `Aller ici : ${cost * (u.struck ? 2 : 1)} PA sur ${u.ap}.` : `${me().hp} / ${u.max} PV.${can ? ` ${u.ap} PA pour bouger ou frapper.${u.struck ? " Après une attaque, une case coûte 2 PA." : ""}` : ""}`;
  }
}
function place(id: string, p: Pos, fast = false) { const e = $(id); e.classList.toggle("fast", fast); e.style.transform = `translate(${p.x * 100}%,${p.y * 100}%)`; e.style.zIndex = String(10 + p.y); }
function paint(u: Unit) {
  const e = $(u.id);
  e.querySelector<HTMLElement>(".hp i")!.style.width = `${(100 * u.hp) / u.max}%`;
  e.querySelector(".st")!.innerHTML = (["burn", "soak", "slow"] as const).filter((x) => u[x] > 0).map((x) => `<i class="${x}"></i>`).join("");
  e.classList.toggle("shield", u.shield > 0);
  e.classList.toggle("stun", u.stun > 0);
  e.classList.toggle("rage", u.rage);
  e.classList.toggle("ko", u.hp <= 0);
}
const spot = (p: Pos) => ({ left: `${(p.x + 0.5) * CELL}%`, top: `${(p.y + 0.5) * CELL}%` });
function pop(p: Pos, text: string, color: string, up = 0) {
  const e = document.createElement("div");
  e.className = "pop"; e.textContent = text;
  Object.assign(e.style, { color, left: `${(p.x + 0.5) * CELL}%`, top: `${(p.y + 0.35 - up) * CELL}%`, zIndex: "60" });
  $("board").append(e);
  setTimeout(() => e.remove(), 800);
}
function boom(p: Pos, color: string) {
  const e = document.createElement("div");
  e.className = "boom";
  Object.assign(e.style, { left: `${p.x * CELL}%`, top: `${p.y * CELL}%`, zIndex: "50" });
  e.style.setProperty("--c", color);
  $("board").append(e);
  setTimeout(() => e.remove(), 320);
}
async function shoot(from: Pos, to: Pos, color: string) {
  const e = document.createElement("div");
  e.className = "shot";
  e.style.setProperty("--c", color);
  Object.assign(e.style, spot(from), { zIndex: "55" });
  $("board").append(e);
  await e.animate([spot(from), spot(to)], { duration: 110 + 14 * dist(from, to), fill: "forwards" }).finished.catch(() => {});
  e.remove();
}
/** Rejoue ce qui vient d'arriver, vite : les simples déplacements des monstres partent ensemble. */
async function show(events: Event[], was: Fight, id: number) {
  const v = new Map(was.units.map((u) => [u.id, u]));
  const color = (u: Unit) => COLORS[u.element]!;
  for (const [i, e] of events.entries()) {
    if (id !== game) return;
    const u = v.get(e.id)!;
    switch (e.t) {
      case "move": u.pos = { ...e.to }; place(e.id, e.to, e.fast); { const next = events[i + 1]; await wait(e.fast ? 140 : next?.t === "move" ? 50 : 230); } break;
      case "cast":
        $(e.id).classList.add("act");
        if (e.far) await shoot(u.pos, e.target, color(u)); else await wait(90);
        $(e.id).classList.remove("act");
        for (const c of e.cells) boom(c, color(u));
        break;
      case "strike": for (const c of e.cells) boom(c, "#ff3b4e"); u.plan = null; await wait(170); break;
      case "hit": u.hp -= e.n; paint(u); $(e.id).classList.add("hurt"); setTimeout(() => $(e.id)?.classList.remove("hurt"), 130); pop(u.pos, e.n ? `-${e.n}` : "Bloqué", u.side === "heroes" ? "#ff9b8d" : "#fff", e.why ? 0.5 : 0); await wait(e.why === "feu" ? 60 : 130); break;
      case "heal": u.hp += e.n; paint(u); pop(u.pos, `+${e.n}`, "#a6f08c"); await wait(120); break;
      case "shield": u.shield = e.n; paint(u); pop(u.pos, `Bouclier ${e.n}`, "#f3e6cd"); await wait(120); break;
      case "state": u[e.state] = 1; paint(u); break;
      case "combo": pop(u.pos, "Bonus !", "#ffd35c", 0.6); break;
      case "rage": u.rage = true; paint(u); pop(u.pos, "En colère !", "#ff5a4c", 0.6); await wait(450); break;
      case "stun": u.stun = 1; paint(u); pop(u.pos, "Assommé !", "#ffd35c", 0.6); await wait(200); break;
      case "plan": for (const c of e.cells) $(`c${c.x}-${c.y}`).classList.add("red"); await wait(120); break;
      case "ko": paint(u); await wait(80); break;
    }
  }
  await wait(60);
}
menu();
