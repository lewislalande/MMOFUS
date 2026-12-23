import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadWorld } from "@mmo/content";
import { characterStats, validSpells } from "@mmo/game-core";
import type { Character } from "@mmo/game-core";
import { cleanName, EXPIRED, NAME, OUTDATED, PARTY_MAX, PORT, validName, WORLD_ROOM } from "@mmo/protocol";
import type { JoinOptions, ToClient, ToServer, WorldView } from "@mmo/protocol";
import { spellCards, toggleSpell } from "./cards.ts";
import { FightUi } from "./fight-ui.ts";
import { spriteUrl } from "./sprites.ts";
import { startWorld } from "./world-scene.ts";

const content = loadContent();
const world = loadWorld(content);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const memory = {
  get: (k: string) => { try { return localStorage.getItem(`mmofus-${k}`); } catch { return null; } },
  drop: (k: string) => { try { localStorage.removeItem(`mmofus-${k}`); } catch { /* navigation privée */ } },
  set: (k: string, v: string) => { try { localStorage.setItem(`mmofus-${k}`, v); } catch { /* navigation privée */ } },
};
const version = document.querySelector<HTMLMetaElement>('meta[name="mmofus-version"]')?.content;
/** Recharge la page pour avoir la dernière version, puis rentre dans le monde. Une seule fois, pour ne pas boucler. */
let reloading = false;
const RELOAD = "mmofus-recharge";
function update(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD)) return false;
    sessionStorage.setItem(RELOAD, "1");
  } catch { return false; }
  reloading = true;
  location.reload();
  return true;
}

$("pick").innerHTML = Object.values(content.creatures).map((c, i) =>
  `<label><input type="radio" name="creature" value="${c.id}" ${(memory.get("creature") ?? "cendrel") === c.id || (!memory.get("creature") && i === 0) ? "checked" : ""}><img src="${spriteUrl(c.id)}" alt="">${c.name}<small>${content.elements[c.element]!.name}</small></label>`).join("");
$<HTMLInputElement>("name").value = memory.get("nom") ?? "";

$<HTMLImageElement>("backface").src = spriteUrl(memory.get("creature") ?? "cendrel");
const scene = await startWorld($("world"), world, content);
const dev = location.port === "5173";
const client = new Client(dev ? `http://${location.hostname}:${PORT}` : location.origin);
let room: Room | null = null;
const view = () => room!.state as unknown as WorldView;
const send = <T extends keyof ToServer>(type: T, message: ToServer[T]) => { if (room?.connection.isOpen) room.send(type, message); };
const listen = <T extends keyof ToClient>(r: Room, type: T, f: (m: ToClient[T]) => void) => r.onMessage(type as string, f);
let hero: Character | null = null;
let aura: string | null = null;
let invitation: string | null = null;

const ui = new FightUi(content, (command) => send("fight", command));
ui.onClose = () => { scene.wake(); drawHero(); };

type Mode = "create" | "login";
let mode: Mode = memory.get("compte") ? "login" : "create";
function setMode(next: Mode) {
  mode = next;
  $("mode-login").setAttribute("aria-pressed", String(next === "login"));
  $("mode-create").setAttribute("aria-pressed", String(next === "create"));
  $("pick").hidden = next === "login";
  $("password").setAttribute("autocomplete", next === "login" ? "current-password" : "new-password");
  $("go").textContent = next === "login" ? "Entrer dans le monde" : "Créer et entrer";
  $("oops").textContent = "";
}
$("mode-login").addEventListener("click", () => setMode("login"));
$("mode-create").addEventListener("click", () => setMode("create"));
setMode(mode);

/** Tente d'entrer. Renvoie faux si le serveur a refusé, avec l'explication affichée. */
async function connect(options: JoinOptions): Promise<boolean> {
  $<HTMLButtonElement>("go").disabled = true;
  $("oops").textContent = "";
  try {
    room = await client.joinOrCreate(WORLD_ROOM, { ...options, version });
    const r = room;
    // À écouter tout de suite : le serveur envoie le personnage dès l'entrée.
    listen(r, "welcome", (w) => {
      if (w.token) memory.set("jeton", w.token);
      $<HTMLInputElement>("autojoin").checked = w.autoJoin;
      if (!w.durable) toast("Attention : la progression n'est pas encore sauvegardée.");
    });
    listen(r, "hero", (h) => { hero = h; memory.set("nom", h.name); memory.set("compte", "1"); memory.set("creature", h.creature); if (!ui.open) drawHero(); });
    listen(r, "fight", (u) => { if (u.fresh) { for (const id of ["book", "people"]) $<HTMLDialogElement>(id).close(); scene.sleep(); } ui.receive(u); });
    listen(r, "fightLeft", () => ui.close());
    listen(r, "refused", (why) => { if (ui.open) ui.refused(why); else toast(why === "combat-full" ? "Ce combat est complet." : why === "too-far" ? "Tu es trop loin." : "Trop tard, le combat a commencé."); });
    listen(r, "invited", (i) => { invitation = i.from; $("invitetext").textContent = `${i.name} t'invite dans son groupe.`; $("invite").hidden = false; });
    listen(r, "notice", toast);
    await new Promise<void>((done) => {
      const check = () => { if (view().players?.get(r.sessionId)) { r.onStateChange.remove(check); done(); } };
      r.onStateChange(check);
      check();
    });
    enter(r);
    try { sessionStorage.removeItem(RELOAD); } catch { /* sans importance */ }
    return true;
  } catch (error) {
    room = null;
    const message = error instanceof Error ? error.message : "";
    if (message === OUTDATED && update()) return false;
    if (message === EXPIRED) { memory.drop("jeton"); setMode("login"); }
    // Les refus du serveur sont déjà en français ; le reste vient du réseau.
    $("oops").textContent = /^(Choisis|Ce |Cette|Recharge|Reconnecte|Trop|La sauvegarde)/.test(message) ? message : "Impossible de joindre le serveur. Réessaie dans une minute, il se réveille peut-être.";
    return false;
  } finally { $<HTMLButtonElement>("go").disabled = false; }
}

$<HTMLFormElement>("join").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target as HTMLFormElement);
  const name = cleanName(form.get("name"));
  const password = String(form.get("password"));
  if (!validName(name)) { $("oops").textContent = `Choisis un nom de ${NAME.min} à ${NAME.max} lettres ou chiffres.`; return; }
  const ok = await connect(mode === "login" ? { mode, name, password } : { mode, name, password, creature: String(form.get("creature")) });
  if (ok) { $<HTMLInputElement>("password").value = ""; setMode("login"); }
});

function enter(r: Room) {
  $("gate").hidden = true;
  $("gate").classList.remove("back");
  for (const id of ["where", "map", "dock"]) $(id).hidden = false;
  (document.activeElement as HTMLElement | null)?.blur();
  scene.connect({ me: r.sessionId, view, send: (input) => send("move", input) });
  drawHero();
  // Entré directement dans un combat : le monde attend.
  if (ui.open) scene.sleep();
  r.onDrop(() => { $("lost").hidden = false; });
  r.onReconnect(() => { $("lost").hidden = true; scene.resync(); });
  r.onError((code, message) => console.warn("Erreur du serveur", code, message));
  r.onLeave((code) => {
    if (room !== r) return;
    room = null;
    if (ui.open) ui.close();
    scene.connect(null);
    for (const id of ["where", "map", "dock", "foe", "aura", "lost", "invite"]) $(id).hidden = true;
    $("gate").hidden = false;
    for (const id of ["book", "people"]) $<HTMLDialogElement>(id).close();
    const name = memory.get("nom");
    if (name) $<HTMLInputElement>("name").value = name;
    // Coupure ou mise à jour du serveur : on retente seul avec le jeton.
    if (code !== 4001 && code !== 1000 && code !== 4000) { if (memory.get("jeton")) $("gate").classList.add("back"); setTimeout(() => { if (!room) resume(); }, 3000); }
    $("oops").textContent = code === 1000 || code === 4000 ? "" : code === 4001 ? "Ton personnage est connecté ailleurs." : "La connexion au serveur est coupée.";
  });
}

scene.onZone = (safe) => {
  $("where").classList.toggle("wild", !safe);
  $("zone").textContent = safe ? "Village" : world.name;
};
scene.onNear = (id) => {
  const e = id ? content.encounters[id]! : null;
  $("foe").hidden = !e;
  if (!e) return;
  $("foeart").innerHTML = e.monsters.map((m) => `<img src="${spriteUrl(m)}" alt="">`).join("");
  $("foename").textContent = e.name;
  const types = [...new Set(e.monsters.map((m) => content.elements[content.monsters[m]!.element]!.name))].join(", ");
  $("foetext").textContent = `Difficulté ${e.difficulty}, niveau ${e.level}. ${e.monsters.length} monstre${e.monsters.length > 1 ? "s" : ""} : ${types}. Touche-les pour lancer le combat.`;
};
scene.onAura = (id) => { aura = id; drawAura(); };
scene.onCare = (near) => { $("heal").hidden = !near; };

function drawAura() {
  const f = aura && room ? view().fights.get(aura) : undefined;
  $("aura").hidden = !f;
  if (!f) return;
  const e = content.encounters[f.encounter]!;
  $("auraname").textContent = `Combat : ${e.name}`;
  $("auratext").textContent = `Difficulté ${e.difficulty}. ${f.players} / ${content.rules.maxPlayers} joueurs. Début dans ${f.seconds} s.`;
}
const join = () => { if (aura && !ui.open) send("joinFight", aura); };
$("joinfight").addEventListener("click", join);
addEventListener("keydown", (e) => { if (e.code === "KeyE" && !(e.target as Element).closest?.("input, dialog")) join(); });

let toastTimer = 0;
function toast(message: string) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $("toast").hidden = true; }, 3000);
}

// ---------- Personnage ----------

let draft: string[] = [];
function drawHero() {
  if (!hero) return;
  const { rules } = content;
  const { maxHp } = characterStats(hero, content);
  $<HTMLImageElement>("face").src = spriteUrl(hero.creature);
  $("heroname").textContent = hero.name;
  $("herohp").textContent = `${hero.hp} / ${maxHp} PV`;
  $("herobar").style.width = `${(100 * hero.hp) / maxHp}%`;
  $("herolevel").textContent = `Niveau ${hero.level}`;
  $("heroxp").textContent = hero.level >= rules.maxLevel ? "Niveau maximum" : `${hero.xp} / ${rules.xpPerLevel * hero.level} XP`;
  const berry = $<HTMLButtonElement>("berry");
  berry.textContent = `Baie +${rules.berryHeal} PV (${hero.berries})`;
  berry.disabled = hero.hp >= maxHp || hero.berries === 0;
  $<HTMLButtonElement>("heal").disabled = hero.hp >= maxHp;
}
function drawBook() {
  if (!hero) return;
  $("booktitle").textContent = `Tes sorts : ${draft.length} sur ${content.rules.equippedSpells}`;
  $("cards").innerHTML = spellCards({ ...hero, spells: draft }, content);
}
$("berry").addEventListener("click", () => send("berry", null));
$("heal").addEventListener("click", () => send("heal", null));
$("openbook").addEventListener("click", () => { if (!hero) return; draft = [...hero.spells]; drawBook(); $<HTMLDialogElement>("book").showModal(); });
$("closebook").addEventListener("click", () => $<HTMLDialogElement>("book").close());
$("cards").addEventListener("click", (e) => {
  const id = (e.target as Element).closest<HTMLElement>("[data-spell]")?.dataset.spell;
  if (!id) return;
  draft = toggleSpell(draft, id, content);
  drawBook();
  $(`spell-${id}`)?.focus();
  // Chaque choix valide est enregistré ; une liste vide attend un sort.
  if (validSpells(draft, content)) send("spells", draft);
});

// ---------- Carte et liste des joueurs ----------

const mini = $<HTMLCanvasElement>("mini");
const base = document.createElement("canvas");
base.width = world.width;
base.height = world.height;
const paint = base.getContext("2d")!;
const TINTS: Record<string, string> = { grass: "#86bf62", path: "#d8bd8c", blight: "#5d4a63", road: "#7a7886", tree: "#3f7f4c", deadTree: "#3c2f45", ruin: "#a49eae", rubble: "#847d8e", acid: "#c25bc4" };
world.terrain.forEach((row, y) => row.forEach((t, x) => { paint.fillStyle = TINTS[t]!; paint.fillRect(x, y, 1, 1); }));
for (const b of world.buildings) { paint.fillStyle = "#fff0c8"; paint.fillRect(b.x, b.y, b.w, b.h); }

/** Rentre avec le jeton gardé par ce navigateur, s'il y en a un. */
function resume() {
  const token = memory.get("jeton");
  if (!token) return;
  $("gate").classList.add("back");
  void connect({ mode: "token", token }).then((ok) => { if (!ok && !reloading) $("gate").classList.remove("back"); });
}
resume();

// ---------- Joueurs et groupe ----------

$("accept").addEventListener("click", () => answer(true));
$("refuse").addEventListener("click", () => answer(false));
function answer(accept: boolean) {
  if (invitation) send("answer", { from: invitation, accept });
  invitation = null;
  $("invite").hidden = true;
}
$("openpeople").addEventListener("click", () => { drawPeople(); $<HTMLDialogElement>("people").showModal(); });
$("closepeople").addEventListener("click", () => $<HTMLDialogElement>("people").close());
$("autojoin").addEventListener("change", (e) => send("autoJoin", (e.target as HTMLInputElement).checked));
$("quitparty").addEventListener("click", () => send("leaveParty", null));
$("logout").addEventListener("click", () => { memory.drop("jeton"); void room?.leave(); });
$("list").addEventListener("click", (e) => { const id = (e.target as Element).closest<HTMLElement>("[data-invite]")?.dataset.invite; if (id) send("invite", id); });

function mates(): string[] {
  const me = view().players.get(room!.sessionId);
  return me?.party ? [...view().players].filter(([id, p]) => id !== room!.sessionId && p.party === me.party).map(([, p]) => p.name) : [];
}
let shown = "";
function drawPeople() {
  if (!room || !view().players) return;
  const me = view().players.get(room.sessionId);
  const rows = [...view().players].filter(([id]) => id !== room!.sessionId).map(([, p]) => p);
  // Ne redessine que si quelque chose change, pour ne pas perdre un clic.
  const key = JSON.stringify([me?.party, rows.map((p) => [p.id, p.name, p.level, p.party, p.fight !== "", p.online])]);
  if (key === shown) return;
  shown = key;
  $("quitparty").hidden = !me?.party;
  $("list").replaceChildren(...(rows.length ? rows : [null]).map((p) => {
    const li = document.createElement("li");
    if (!p) { li.textContent = "Personne d'autre n'est connecté pour l'instant."; return li; }
    const mate = me?.party && p.party === me.party;
    const img = document.createElement("img");
    img.src = spriteUrl(p.creature);
    img.alt = "";
    const text = document.createElement("span");
    const small = document.createElement("small");
    small.textContent = `Niveau ${p.level}${mate ? ", dans ton groupe" : p.party ? ", déjà en groupe" : ""}${p.fight ? ", en combat" : ""}${p.online ? "" : ", absent"}`;
    text.append(p.name, small);
    li.append(img, text);
    if (!p.party && p.online) {
      const b = document.createElement("button");
      b.textContent = "Inviter";
      b.dataset.invite = p.id;
      li.append(b);
    }
    return li;
  }));
}

// Filet de sécurité : marqué en combat par le serveur, mais sans écran de combat.
let unseen = 0;
setInterval(() => {
  const me = room && view().players?.get(room.sessionId);
  unseen = me?.fight && me.online && !ui.open ? unseen + 1 : 0;
  if (unseen >= 2) { unseen = 0; send("sync", null); }
}, 1000);

setInterval(() => {
  if (!room || !view().players) return;
  drawAura();
  const c = mini.getContext("2d")!;
  const k = mini.width / world.width;
  c.imageSmoothingEnabled = false;
  c.drawImage(base, 0, 0, mini.width, mini.height);
  const dot = (x: number, y: number, color: string, r: number) => { c.fillStyle = color; c.strokeStyle = "#241a30"; c.lineWidth = 2; c.beginPath(); c.arc(x * k, y * k, r, 0, 7); c.fill(); c.stroke(); };
  for (const g of view().groups.values()) dot(g.x, g.y, "#ff5a5f", 5);
  const party = view().players.get(room.sessionId)?.party;
  for (const [id, p] of view().players) if (id !== room.sessionId) dot(p.x, p.y, party && p.party === party ? "#8df08a" : "#7fd8f5", 6);
  dot(scene.position.x, scene.position.y, "#ffd35c", 8);
  const names = [...view().players.values()].map((p) => (p.online ? p.name : `${p.name} (absent)`));
  const team = mates();
  $("team").textContent = team.length ? `Groupe (${team.length + 1} / ${PARTY_MAX}) : ${team.join(", ")}` : "";
  if ($<HTMLDialogElement>("people").open) drawPeople();
  $("who").textContent = `${names.length} joueur${names.length > 1 ? "s" : ""} : ${names.slice(0, 8).join(", ")}${names.length > 8 ? "…" : ""}`;
}, 200);
