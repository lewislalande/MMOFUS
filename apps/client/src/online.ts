import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadInteriors, loadWorld } from "@mmo/content";
import { canPay, canPray, canTravel, canUpgrade, characterStats, currentQuest, doorOf, gemPoints, hasRanks, nextRoom, openCenters, questLoot, questProgress, skillPoints, spendStats, statPoints, STATS, validSpells } from "@mmo/game-core";
import type { Building, Character, Stat, World } from "@mmo/game-core";
import { cleanName, EXPIRED, NAME, OUTDATED, PARTY_MAX, PORT, validName, WORLD_ROOM } from "@mmo/protocol";
import type { JoinOptions, ToClient, ToServer, WorldView } from "@mmo/protocol";
import { ownSpells, toggleSpell } from "./cards.ts";
import { FightUi } from "./fight-ui.ts";
import { berryArt, coinArt, gemArt, itemArt, lootArt, oreArt, talentArt, spriteUrl } from "./sprites.ts";
import { describeSpell, describeTalent, rangeText } from "./text.ts";
import { startWorld } from "./world-scene.ts";
import type { Spot } from "./world-scene.ts";

const DIALOGS = ["book", "people", "talk", "bag", "shop", "bench", "shrine"];
const content = loadContent();
const world = loadWorld(content);
const interiors = loadInteriors(content, world);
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
const scene = await startWorld($("world"), world, interiors, content);
const dev = location.port === "5173";
const client = new Client(dev ? `http://${location.hostname}:${PORT}` : location.origin);
let room: Room | null = null;
const view = () => room!.state as unknown as WorldView;
const send = <T extends keyof ToServer>(type: T, message: ToServer[T]) => { if (room?.connection.isOpen) room.send(type, message); };
const listen = <T extends keyof ToClient>(r: Room, type: T, f: (m: ToClient[T]) => void) => r.onMessage(type as string, f);
let hero: Character | null = null;
let aura: string | null = null;
let invitation: string | null = null;
let spots: Spot[] = [];

const ui = new FightUi(content, (command) => send("fight", command));
ui.onClose = () => { scene.wake(); drawHero(); drawAct(); };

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
    listen(r, "hero", (h) => { hero = h; memory.set("nom", h.name); memory.set("compte", "1"); memory.set("creature", h.creature); if (!ui.open) { drawHero(); drawAct(); if ($<HTMLDialogElement>("book").open) drawBook(); drawBag(); drawShop(); drawBench(); drawShrine(); } });
    listen(r, "fight", (u) => { if (u.fresh) { for (const id of DIALOGS) $<HTMLDialogElement>(id).close(); scene.sleep(); } ui.receive(u); });
    listen(r, "fightLeft", () => ui.close());
    listen(r, "refused", (why) => { if (ui.open) ui.refused(why); else toast(why === "combat-full" ? "Ce combat est complet." : why === "too-far" ? "Tu es trop loin." : why === "not-invited" ? "Ce combat a commencé sans toi. Tu pourras rejoindre le suivant." : "Trop tard, le combat a commencé."); });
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
  r.onDrop(() => { asked = 0; $("lost").hidden = false; });
  r.onReconnect(() => { asked = 0; $("lost").hidden = true; scene.resync(); });
  r.onError((code, message) => console.warn("Erreur du serveur", code, message));
  r.onLeave((code) => goHome(r, code));
}
/** Code d'une sortie voulue par le joueur. */
const BYE = 4000;
/** Quitte le monde et revient à l'accueil. N'attend jamais le serveur : il peut répondre tard, ou plus du tout. */
function goHome(r: Room, code: number) {
  if (room !== r) return;
  room = null;
  asked = 0;
  if (ui.open) ui.close();
  scene.connect(null);
  for (const id of ["where", "map", "dock", "foe", "aura", "lost", "invite", "act"]) $(id).hidden = true;
  $("gate").hidden = false;
  for (const id of DIALOGS) $<HTMLDialogElement>(id).close();
  const name = memory.get("nom");
  if (name) $<HTMLInputElement>("name").value = name;
  // Coupure ou mise à jour du serveur : on retente seul avec le jeton.
  if (code !== 4001 && code !== 1000 && code !== BYE) { if (memory.get("jeton")) $("gate").classList.add("back"); setTimeout(() => { if (!room) resume(); }, 3000); }
  $("oops").textContent = code === 1000 || code === BYE ? "" : code === 4001 ? "Ton personnage est connecté ailleurs." : "La connexion au serveur est coupée.";
}

/** Un serveur devenu muet (Wi-Fi coupé, ordinateur réveillé) ne ferme pas toujours la connexion : on lui demande s'il est là. */
const PING_EVERY = 3000, PING_LATE = 9000;
/** Moment de la question restée sans réponse, ou 0. */
let asked = 0;
setInterval(() => {
  const r = room;
  if (!r || !$("lost").hidden || !r.connection?.isOpen) return;
  if (!asked) { asked = performance.now(); r.ping(() => { asked = 0; }); return; }
  if (performance.now() - asked < PING_LATE) return;
  asked = 0;
  $("lost").hidden = false;
  // Compte comme une coupure : le jeu se reconnecte tout seul.
  r.connection.close();
}, PING_EVERY);

scene.onZone = (zone) => {
  $("where").classList.toggle("wild", !zone?.safe);
  $("zone").textContent = zone?.name ?? world.name;
};
scene.onNear = (id) => {
  const e = id ? content.encounters[id]! : null;
  $("foe").hidden = !e;
  if (!e) return;
  $("foeart").innerHTML = e.monsters.map((m) => `<img src="${spriteUrl(m)}" alt="">`).join("");
  $("foename").textContent = e.name;
  const types = [...new Set(e.monsters.map((m) => content.elements[content.monsters[m]!.element]!.name))].join(", ");
  $("foetext").textContent = `${e.hint ? `${e.hint} ` : ""}Difficulté ${e.difficulty}, niveau ${e.level}. ${e.monsters.length} monstre${e.monsters.length > 1 ? "s" : ""} : ${types}. Touche-les pour lancer le combat.`;
};
scene.onAura = (id) => { aura = id; drawAura(); };
scene.onSpots = (s) => { spots = s; drawAct(); };
// Les portes et habitants à portée étaient ceux de l'ancien lieu.
scene.onPlace = () => { spots = []; drawHero(); drawAct(); };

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
addEventListener("keydown", (e) => { if (e.code !== "KeyE" || e.repeat || (e.target as Element).closest?.("input, dialog")) return; if (aura) join(); else act(); });

let toastTimer = 0;
function toast(message: string) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $("toast").hidden = true; }, 3000);
}

// ---------- Personnage ----------

const people = [world, ...Object.values(interiors).map((i) => i.world)].flatMap((w) => w.npcs);
const npc = (id: string) => people.find((n) => n.id === id)!;
/** Avancement, et ce qu'il reste à trouver pour une chasse. */
function progress(): string {
  const p = hero && questProgress(hero, content), now = hero && currentQuest(hero, content);
  if (!p || !now) return "";
  const { goal, id } = now.quest;
  const left = goal.type === "hunt" ? goal.monsters.filter((m) => !hero!.quests[id]!.seen?.includes(m)).map((m) => content.monsters[m]!.name) : [];
  return ` (${p.done} / ${p.total})${left.length && left.length < p.total ? `. Il reste : ${left.join(", ")}` : ""}`;
}
/** Où aller pour la quête en cours, si l'endroit est précis. */
function questPlace(): { x: number; y: number } | null {
  const now = hero && currentQuest(hero, content);
  if (!now) return null;
  const { quest: { giver, to, goal }, status } = now;
  // À l'intérieur : le bassin à débloquer, ou le prochain groupe du donjon.
  if (scene.building) {
    if (status !== "active" || !("building" in goal) || goal.building !== scene.building.id) return null;
    const basin = scene.world.buildings.find((b) => b.kind === "basin");
    if (basin) return doorOf(basin);
    const left = new Set([...view().groups.values()].filter((g) => g.place === view().players.get(room!.sessionId)?.place).map((g) => g.encounter));
    return scene.world.groups.find((g) => left.has(g.encounter)) ?? null;
  }
  if (status !== "active") return npc(status === "available" ? giver : to ?? giver);
  if (goal.type === "center" || goal.type === "rooms" || goal.type === "dungeon") return doorOf(world.buildings.find((b) => b.id === goal.building)!);
  // Un gardien caché se trouve en cherchant, pas sur la carte.
  if (goal.type === "boss" && goal.hidden) return null;
  if (goal.type === "boss") return world.groups.find((g) => g.encounter === goal.encounter)!;
  if (goal.type === "shrine") {
    const next = goal.encounters.find((e) => !hero!.quests[now.quest.id]!.seen?.includes(e));
    return next ? world.groups.find((g) => g.encounter === next)! : doorOf(world.buildings.find((b) => b.kind === "statue")!);
  }
  if (goal.type === "upgrade") return world.buildings.filter((b) => b.kind === "bench").map(doorOf)[0]!;
  if (goal.type === "travel") return world.buildings.filter((b) => b.kind === "capsule").map(doorOf).sort((a, b) => far(a) - far(b))[0]!;
  return null;
}
const far = (p: { x: number; y: number }) => Math.hypot(p.x - scene.position.x, p.y - scene.position.y);
/** À qui l'on doit parler pour la quête en cours. */
const waiting = (now: NonNullable<ReturnType<typeof currentQuest>>) => (now.status === "ready" ? now.quest.to ?? now.quest.giver : now.quest.giver);

type Action = { name: string; text: string; label: string; run: () => void };
/** Action possible ici. Un habitant passe avant les bâtiments. */
function action(): Action | null {
  const order = [...spots].sort((a, b) => Number(b.kind === "npc") - Number(a.kind === "npc"));
  for (const s of order) { const a = actionAt(s); if (a) return a; }
  return null;
}
/** Parler, entrer, se soigner ou reprendre ses points. */
function actionAt(spot: Spot): Action | null {
  if (!hero || !room || ui.open) return null;
  if (spot.kind === "npc") {
    const n = npc(spot.id);
    if (n.sells) return { name: n.name, text: n.role ?? "", label: "Acheter", run: () => openShop(n.id) };
    return { name: n.name, text: n.role ?? "", label: "Parler", run: () => talk(n.id) };
  }
  const b = scene.world.buildings.find((x) => x.id === spot.id)!;
  const { maxHp } = characterStats(hero, content), full = hero.hp >= maxHp;
  if (b.interior) return door(b);
  if (b.kind === "exit") return { name: b.name, text: "", label: "Sortir", run: () => send("exit", null) };
  if (b.kind === "basin") {
    const care = scene.building!;
    if (!openCenters(world, hero.centers).some((c) => c.id === care.id)) return { name: b.name, text: "Débloque ce centre : il soigne, et tu te réveilleras ici si tu perds un combat dans le coin.", label: "Débloquer", run: () => { send("heal", null); toast(`${care.name} débloqué !`); } };
    return full ? null : { name: b.name, text: "Rend tous tes PV, gratuitement.", label: "Se soigner", run: () => send("heal", null) };
  }
  if (b.kind === "nest") return full ? null : { name: b.name, text: "Une chaleur douce. Rend tous tes PV.", label: "Se blottir", run: () => send("heal", null) };
  if (b.kind === "hearth") return { name: b.name, text: "Le feu crépite encore.", label: "Se réchauffer", run: () => say({ name: b.name, sprite: "ormeau" }, ["Quelqu'un entretient ce feu, mais la maison est vide. Sur le rebord, une marque de patte, et deux mots gravés : « On revient. »"], [{ label: "S'éloigner" }]) };
  if (b.kind === "capsule") return { name: b.name, text: canTravel(hero, content) ? "Voyage vers un autre centre de soin." : "Une étrange bulle de verre.", label: canTravel(hero, content) ? "Voyager" : "Regarder", run: () => travel(b.center!) };
  if (b.kind === "bench") return { name: b.name, text: canUpgrade(hero, content) ? "Améliore tes gemmes avec des minerais." : "Un établi, une loupe et des pinces minuscules.", label: canUpgrade(hero, content) ? "Améliorer" : "Regarder", run: openBench };
  if (b.kind === "statue") return { name: b.name, text: canPray(hero, content) ? "Elle réveille les talents endormis." : "Un visage voilé, une flamme entre les mains.", label: canPray(hero, content) ? "Prier" : "Regarder", run: openShrine };
  if (b.kind === "altar") {
    const spent = Object.values(hero.stats).some((n) => n > 0) || Object.values(hero.ranks).some((n) => n > 1) || skillPoints(hero, content) < (hero.level - 1) * content.rules.skillPointsPerLevel;
    return spent ? { name: b.name, text: "Reprends tous tes points pour les répartir autrement.", label: "Reprendre", run: confirmRespec } : null;
  }
  return null;
}
/** Porte d'un bâtiment. Certaines restent closes tant qu'une quête ne les ouvre pas. */
function door(b: Building): Action {
  const { needs } = interiors[b.interior!]!;
  if (needs && !hero!.quests[needs]) {
    const why = b.kind === "dungeon" ? "Une porte de métal, scellée. Ormeau en sait peut-être plus." : "La porte est clouée. Quelque chose gratte derrière.";
    return { name: b.name, text: why, label: "Regarder", run: () => toast(why) };
  }
  const care = b.kind === "care" && !openCenters(world, hero!.centers).includes(b);
  const next = nextRoom(hero!, b.id, content);
  const text = care ? "Entre pour débloquer ce centre." : b.kind === "care" ? "Un bassin y soigne tous tes PV." : b.kind === "shop" ? "Jacasse y vend ses potions."
    : b.kind === "temple" ? "L'autel y rend tes points." : b.kind === "dungeon" ? "Donjon : quatre salles, seul ou en groupe. Niveau 10 conseillé." : next ? `Pièce ${next.index + 1} sur ${next.total} à vider.` : "";
  return { name: b.name, text, label: "Entrer", run: () => send("enter", b.id) };
}
function act() { if (!document.querySelector("dialog[open]")) action()?.run(); }
function drawAct() {
  const a = action();
  $("act").hidden = !a;
  if (!a) return;
  $("actname").textContent = a.name;
  $("acttext").textContent = a.text;
  $("actgo").textContent = `${a.label} (E)`;
}
$("actgo").addEventListener("click", act);

// ---------- Dialogues ----------

function say(who: { name: string; sprite: string }, pages: string[], last: { label: string; run?: () => void }[]) {
  $<HTMLImageElement>("talkface").src = spriteUrl(who.sprite);
  $("talkname").textContent = who.name;
  let page = 0;
  const box = $<HTMLDialogElement>("talk");
  const show = () => {
    $("talktext").textContent = pages[page]!;
    const choices = page < pages.length - 1 ? [{ label: "Continuer", run: () => { page++; show(); } }] : last;
    $("talkgo").replaceChildren(...choices.map((c, i) => {
      const b = document.createElement("button");
      b.textContent = c.label;
      if (i === 0) b.className = "go";
      b.addEventListener("click", () => { if (page >= pages.length - 1 && choices === last) box.close(); c.run?.(); });
      return b;
    }));
    $("talkgo").querySelector("button")?.focus();
  };
  if (!box.open) { scene.halt(); box.showModal(); }
  show();
}
function talk(id: string) {
  const n = npc(id);
  const now = hero && currentQuest(hero, content);
  const mine = now && [now.quest.giver, now.quest.to ?? now.quest.giver].includes(id);
  if (!now || !mine || (now.status === "available" && now.quest.giver !== id)) return say(n, [n.idle[Math.floor(Math.random() * n.idle.length)]!], [{ label: "Au revoir" }]);
  const { quest, status } = now;
  if (status === "available") return say(n, quest.offer, [{ label: "J'y vais", run: () => send("quest", { id: quest.id, action: "accept" }) }, { label: "Plus tard" }]);
  if (status === "active" || waiting(now) !== id) return say(n, status === "active" ? quest.reminder : [`${quest.back}.`], [{ label: "D'accord" }]);
  const { xp, berries, coins, bracelet, gems = [] } = quest.reward;
  const parts = [`${xp} XP`, amount(coins), ...(berries ? [`${berries} baie${berries > 1 ? "s" : ""}`] : []), ...(bracelet ? ["le bracelet"] : []), ...(gems.length ? [`${gems.length} gemme${gems.length > 1 ? "s" : ""}`] : []), ...(quest.reward.title ? ["un titre"] : [])];
  say(n, quest.thanks, [{
    label: `Recevoir ${parts.slice(0, -1).join(", ")} et ${parts.at(-1)}`,
    run: () => {
      const level = hero!.level;
      send("quest", { id: quest.id, action: "finish" });
      // La suite s'enchaîne quand le serveur a répondu.
      setTimeout(() => { if (hero!.level > level) toast(`Tu passes au niveau ${hero!.level} !`); const next = currentQuest(hero!, content); if (next?.status === "available" && next.quest.giver === id && !ui.open) talk(id); }, 700);
    },
  }]);
}
/** Capsule : choix du centre de soin où réapparaître. */
function travel(from: string) {
  if (!hero) return;
  const who = { name: "Capsule", sprite: "capsule" };
  if (!canTravel(hero, content)) return say(who, ["Une bulle de verre laissée par les humains. Elle ronronne doucement. Quelqu'un doit bien savoir s'en servir…"], [{ label: "S'éloigner" }]);
  const others = openCenters(world, hero.centers).filter((b) => b.id !== from);
  if (!openCenters(world, hero.centers).some((b) => b.id === from)) return say(who, ["Cette capsule se réveillera quand tu auras débloqué le centre de soin d'à côté."], [{ label: "D'accord" }]);
  if (others.length === 0) return say(who, ["Tu ne connais pas encore d'autre centre de soin."], [{ label: "D'accord" }]);
  say(who, ["Où veux-tu aller ?"], [...others.map((b) => ({ label: b.name, run: () => { send("travel", b.id); scene.flash(); } })), { label: "Rester ici" }]);
}
function confirmRespec() {
  say({ name: "Temple", sprite: "ormeau" }, ["Reprendre tous tes points ? Tu retrouveras tes sorts de départ, et tu pourras tout répartir à nouveau. C'est gratuit."],
    [{ label: "Reprendre mes points", run: () => send("respec", null) }, { label: "Non, garder" }]);
}

// ---------- Sac et marchand ----------

const picture = (url: string) => (url.startsWith("<svg") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(url)}` : url);
const amount = (n: number) => `${n} pièce${n > 1 ? "s" : ""}`;
const purse = (n: number) => `<img src="${picture(coinArt)}" alt="">${amount(n)}`;
/** Redessine une liste sans perdre le bouton choisi au clavier. */
function redraw(id: string, html: string) {
  const focused = document.activeElement?.id;
  $(id).innerHTML = html;
  if (focused) document.getElementById(focused)?.focus();
}
const good = (art: string, name: string, text: string, button: string) =>
  `<div class="good"><img src="${picture(art)}" alt=""><span><b>${name}</b><small>${text}</small></span>${button}</div>`;
const items = Object.values(content.items);
const gemsOwned = (h: Character) => Object.entries(h.gems).map(([id, n]) => [content.gems[id]!, n] as const);
const gemEffect = (stat: Stat, points: number) => STAT_TEXT[stat](content.rules.statValue[stat] * points)[1];
const potionArt = (id: string) => itemArt(content.items[id]!.heal === Math.max(...items.map((i) => i.heal)));

function drawBag() {
  if (!hero || !$<HTMLDialogElement>("bag").open) return;
  const h = hero, { maxHp } = characterStats(h, content), full = h.hp >= maxHp;
  $("bagcoins").innerHTML = purse(h.coins);
  $("bagtext").textContent = full ? `${h.hp} / ${maxHp} PV. Tu es en pleine forme.` : `${h.hp} / ${maxHp} PV`;
  const use = (id: string, name: string, n: number) => `<button id="use-${id}" data-use="${id}" class="go" aria-label="Utiliser : ${name}" ${full || n === 0 ? "disabled" : ""}>Utiliser</button>`;
  redraw("bagitems", good(berryArt, `Baie de soin × ${h.berries}`, `Rend ${content.rules.berryHeal} PV`, use("baie", "Baie de soin", h.berries))
    + items.filter((i) => h.items[i.id]).map((i) => good(potionArt(i.id), `${i.name} × ${h.items[i.id]}`, `Rend ${i.heal} PV`, use(i.id, i.name, h.items[i.id]!))).join("")
    + questLoot(h, content).map((name) => good(lootArt(name), name, "Objet de quête", "<span></span>")).join("")
    + gemsOwned(h).map(([g, n]) => good(gemArt(g.stat, g.points), `${g.name} × ${n}`, "À sertir depuis « Personnage »", "<span></span>")).join("")
    + Object.entries(h.ores).map(([id, n]) => good(oreArt(id), `${content.ores[id]!.name} × ${n}`, "Pour la table de sertissage", "<span></span>")).join(""));
}
$("openbag").addEventListener("click", () => { if (!hero) return; scene.halt(); $<HTMLDialogElement>("bag").showModal(); drawBag(); });
$("closebag").addEventListener("click", () => $<HTMLDialogElement>("bag").close());
$("bagitems").addEventListener("click", (e) => {
  const id = (e.target as Element).closest<HTMLButtonElement>("button")?.dataset.use;
  if (id === "baie") send("berry", null); else if (id) send("use", id);
});

// ---------- Statue : talents ----------

function openShrine() {
  if (!hero) return;
  if (!canPray(hero, content)) return say({ name: "Statue de la déesse", sprite: "leuvernis" }, ["Une silhouette de pierre, une flamme entre les mains. Le vernis s'écaille un peu. L'endroit est trop agité pour prier : il faudrait d'abord chasser les monstres de la grotte."], [{ label: "S'éloigner" }]);
  scene.halt();
  $<HTMLDialogElement>("shrine").showModal();
  drawShrine();
}
const talentCard = (id: string, button: string) => { const t = content.talents[id]!; return good(talentArt(t.element), t.name, `${describeTalent(t, content)}.`, button); };
function drawShrine() {
  if (!hero || !$<HTMLDialogElement>("shrine").open) return;
  const h = hero, element = content.creatures[h.creature]!.element;
  $("shrinetext").textContent = h.talent ? `Ton talent : ${content.talents[h.talent]!.name}. Tu peux en changer ici quand tu veux.` : "Tu fermes les yeux. Quelque chose s'éveille en toi. Que choisis-tu ? Tu pourras revenir en changer.";
  redraw("shrinetalents", Object.values(content.talents).filter((t) => t.element === element).map((t) =>
    talentCard(t.id, h.talent === t.id ? "<b>Choisi</b>" : `<button id="talent-${t.id}" data-talent="${t.id}" class="go" aria-label="Choisir : ${t.name}">Choisir</button>`).replace('class="good"', h.talent === t.id ? 'class="good chosen"' : 'class="good"')).join(""));
}
$("closeshrine").addEventListener("click", () => $<HTMLDialogElement>("shrine").close());
$("shrinetalents").addEventListener("click", (e) => { const id = (e.target as Element).closest<HTMLButtonElement>("button")?.dataset.talent; if (id) send("pray", id); });

// ---------- Table de sertissage ----------

/** Dernière amélioration demandée : réussie quand on possède une gemme de plus. */
let wish: { id: string; had: number } | null = null;
function openBench() {
  if (!hero) return;
  wish = null;
  if (!canUpgrade(hero, content)) return say({ name: "Table de sertissage", sprite: "leucocu" }, ["Une vieille table, une loupe, des pinces minuscules. Leucocu te montrera peut-être comment t'en servir."], [{ label: "D'accord" }]);
  scene.halt();
  $<HTMLDialogElement>("bench").showModal();
  drawBench();
}
function drawBench() {
  if (!hero || !$<HTMLDialogElement>("bench").open) return;
  const h = hero;
  $("benchores").innerHTML = Object.values(content.ores).map((o) => `<div class="${h.ores[o.id] ? "" : "miss"}"><img src="${picture(oreArt(o.id))}" alt=""><b>${h.ores[o.id] ?? 0}</b><span>${o.name}</span></div>`).join("");
  // Une ligne par sorte de gemme, qu'elle soit dans le sac ou sur le bracelet.
  const count = new Map<string, number>(Object.entries(h.gems));
  for (const id of h.bracelet ?? []) count.set(id, (count.get(id) ?? 0) + 1);
  const all = [...count].map(([id, n]) => [content.gems[id]!, n] as const).sort(([a], [b]) => Number(!a.next) - Number(!b.next));
  const done = wish !== null && (count.get(wish.id) ?? 0) > wish.had;
  $("benchtext").textContent = done ? `Réussi ! ${content.gems[wish!.id]!.name} : ${gemEffect(content.gems[wish!.id]!.stat, content.gems[wish!.id]!.points)}.` : all.some(([g]) => g.next) ? "Améliorer une gemme demande un minerai de chaque sorte. Les créatures de la montagne en laissent toujours." : "Aucune gemme à améliorer pour l'instant.";
  redraw("benchgems", all.map(([g, n]) => {
    const now = gemEffect(g.stat, g.points), next = g.next && content.gems[g.next.gem]!;
    const button = next ? `<button id="up-${g.id}" data-up="${g.id}" class="go" aria-label="Améliorer : ${g.name}" ${canPay(h, g.next!.ores) ? "" : "disabled"}>Améliorer</button>` : "<span></span>";
    return good(gemArt(g.stat, g.points), `${g.name} × ${n}`, next ? `${now}, puis ${gemEffect(next.stat, next.points)}` : `${now}. Au maximum.`, button);
  }).join(""));
}
$("closebench").addEventListener("click", () => $<HTMLDialogElement>("bench").close());
$("benchgems").addEventListener("click", (e) => {
  const id = (e.target as Element).closest<HTMLButtonElement>("button")?.dataset.up;
  if (!id || !hero) return;
  const next = content.gems[id]!.next!.gem;
  wish = { id: next, had: (hero.gems[next] ?? 0) + (hero.bracelet ?? []).filter((x) => x === next).length };
  send("upgrade", id);
});

let seller = "";
function openShop(id: string) {
  const n = npc(id);
  seller = id;
  $<HTMLImageElement>("shopface").src = spriteUrl(n.sprite);
  $("shopname").textContent = n.name;
  $("shoptext").textContent = n.idle[Math.floor(Math.random() * n.idle.length)]!;
  scene.halt();
  $<HTMLDialogElement>("shop").showModal();
  drawShop();
}
function drawShop() {
  if (!hero || !$<HTMLDialogElement>("shop").open) return;
  const h = hero;
  $("shopcoins").innerHTML = purse(h.coins);
  redraw("shopitems", npc(seller).sells!.map((id) => {
    const i = content.items[id]!, owned = h.items[id] ?? 0, full = owned >= i.max;
    const why = full ? "Sac plein" : h.coins < i.price ? `Il te manque ${amount(i.price - h.coins)}` : `Tu en as ${owned}`;
    return good(potionArt(id), i.name, `Rend ${i.heal} PV. ${why}`, `<button id="buy-${id}" data-buy="${id}" class="go" aria-label="Acheter : ${i.name}, ${amount(i.price)}" ${full || h.coins < i.price ? "disabled" : ""}>${amount(i.price)}</button>`);
  }).join(""));
}
$("closeshop").addEventListener("click", () => $<HTMLDialogElement>("shop").close());
$("shopitems").addEventListener("click", (e) => { const id = (e.target as Element).closest<HTMLButtonElement>("button")?.dataset.buy; if (id) send("buy", id); });

// ---------- Personnage : points et sorts ----------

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
  const heals = hero.berries + Object.values(hero.items).reduce((a, b) => a + b, 0);
  $("openbag").textContent = `Sac (${heals})`;
  const free = statPoints(hero, content) + skillPoints(hero, content);
  const gem = hero.bracelet !== null && hero.bracelet.length < rules.braceletSlots && gemsOwned(hero).length > 0;
  $("openbook").textContent = free > 0 ? `Personnage (${free})` : gem ? "Personnage (gemme)" : "Personnage";
  $("openbook").classList.toggle("go", free > 0 || gem);
  const now = currentQuest(hero, content);
  $("goal").textContent = !now ? "" : now.status === "available" ? `Va voir ${npc(now.quest.giver).name}${npc(now.quest.giver).place ? `, ${npc(now.quest.giver).place}` : ""}.`
    : now.status === "ready" ? `${now.quest.back}.` : now.quest.goal.type === "shrine" && canPray(hero, content) ? `${now.quest.goal.then}.` : `${now.quest.objective}${progress()}.`;
  for (const n of scene.world.npcs) scene.mark(n.id, !now || waiting(now) !== n.id ? "" : now.status === "available" ? "!" : now.status === "ready" ? "?" : "");
}

const STAT_TEXT: Record<Stat, (n: number) => [string, string]> = {
  vitality: (n) => ["Vitalité", `+${n} PV`], power: (n) => ["Puissance", `+${n} % de dégâts`],
  initiative: (n) => ["Initiative", `+${n}, pour jouer plus tôt`], resistance: (n) => ["Résistance", `+${n} % contre tout`],
};
const plural = (n: number) => `${n} point${n > 1 ? "s" : ""}`;
const STAT_HELP: Record<Stat, string> = {
  vitality: "Tu encaisses plus de coups avant de tomber.", power: "Tes attaques font plus de dégâts. Les soins ne changent pas.",
  initiative: "Tu joues avant ceux qui en ont moins.", resistance: "Tous les coups te font moins mal.",
};
/** Points placés avec + et −, pas encore validés. */
let plan: Record<Stat, number> = { vitality: 0, power: 0, initiative: 0, resistance: 0 };
const planned = () => STATS.reduce((n, s) => n + plan[s], 0);
const clearPlan = () => { plan = { vitality: 0, power: 0, initiative: 0, resistance: 0 }; };
function statValues(h: Character): Record<Stat, string> {
  const v = characterStats(h, content);
  return { vitality: `${v.maxHp} PV`, power: `+${v.power} %`, initiative: `${v.initiative}`, resistance: `${(h.stats.resistance + gemPoints(h, "resistance", content)) * content.rules.statValue.resistance} %` };
}
$("stats4").innerHTML = STATS.map((s) => {
  const [name, effect] = STAT_TEXT[s](content.rules.statValue[s]);
  return `<div class="stat" id="stat-${s}"><img src="${picture(gemArt(s, 1))}" alt=""><div class="what"><b>${name}</b><small>${STAT_HELP[s]}</small><small class="per">1 point : ${effect}</small></div>
    <div class="val"><b></b><i></i></div>
    <div class="step"><button data-less="${s}" aria-label="Retirer un point de ${name}">−</button><b aria-live="polite"></b><button data-more="${s}" class="go" aria-label="Ajouter un point de ${name}">+</button></div></div>`;
}).join("");
/** Les boutons restent en place : on peut appuyer plusieurs fois de suite, ou maintenir. */
function drawStats() {
  if (!hero) return;
  const h = hero, total = statPoints(h, content);
  // Des points ont été repris ou dépensés ailleurs : on repart de zéro.
  if (planned() > total) clearPlan();
  const left = total - planned(), before = statValues(h);
  const after = statValues({ ...h, stats: Object.fromEntries(STATS.map((s) => [s, h.stats[s] + plan[s]])) as Character["stats"] });
  $("statleft").textContent = String(left);
  $("statleft").classList.toggle("none", left === 0);
  $("stattext").textContent = left > 0 ? `${left > 1 ? "points" : "point"} à répartir. Appuie sur + pour renforcer ta créature.`
    : planned() > 0 ? "Tout est placé. Il reste à valider." : `point à répartir. Tu en gagnes ${content.rules.statPointsPerLevel} à chaque niveau.`;
  for (const s of STATS) {
    const row = $(`stat-${s}`), [now, next] = row.querySelectorAll<HTMLElement>(".val b,.val i"), gems = gemPoints(h, s, content);
    row.classList.toggle("up", plan[s] > 0);
    now!.textContent = before[s];
    next!.textContent = plan[s] > 0 ? `→ ${after[s]}` : gems ? `dont ${gems} en gemme${gems > 1 ? "s" : ""}` : "";
    row.querySelector(".step b")!.textContent = plan[s] > 0 ? `+${plan[s]}` : String(h.stats[s]);
    row.querySelector<HTMLButtonElement>("[data-less]")!.disabled = plan[s] === 0;
    row.querySelector<HTMLButtonElement>("[data-more]")!.disabled = left === 0;
  }
  $("stats4").classList.toggle("done", total === 0);
  $("statbar").hidden = planned() === 0;
  $("statok").textContent = `Valider ${plural(planned())}`;
}
function step(s: Stat, by: 1 | -1) {
  if (!hero || (by > 0 ? planned() >= statPoints(hero, content) : plan[s] === 0)) return;
  plan[s] += by;
  drawStats();
}
{
  // Un appui place un point ; maintenir continue.
  let hold = 0;
  const stop = () => { clearTimeout(hold); hold = 0; };
  const act = (b: HTMLButtonElement) => { if (b.dataset.more) step(b.dataset.more as Stat, 1); else step(b.dataset.less as Stat, -1); };
  const button = (e: Event) => (e.target as Element).closest<HTMLButtonElement>("[data-more],[data-less]");
  let held = false;
  $("stats4").addEventListener("pointerdown", (e) => {
    const b = button(e);
    if (!b || e.button !== 0) return;
    held = false;
    const again = () => { held = true; act(b); hold = window.setTimeout(again, 90); };
    hold = window.setTimeout(again, 420);
  });
  for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, stop);
  $("stats4").addEventListener("pointerleave", stop);
  // Le clic couvre aussi le clavier ; il ne compte pas s'il termine un appui long.
  $("stats4").addEventListener("click", (e) => { const b = button(e); if (b && !held) act(b); held = false; });
}
$("statno").addEventListener("click", () => { clearPlan(); drawStats(); });
$("statok").addEventListener("click", () => {
  if (!hero || planned() === 0) return;
  const n = planned(), wanted = { ...plan };
  clearPlan();
  // Affiché tout de suite ; le serveur confirme juste après.
  if (spendStats(hero, wanted, content)) { send("spend", wanted); toast(`${plural(n)} placé${n > 1 ? "s" : ""} !`); }
  drawBook();
  drawHero();
});
let draft: string[] = [];
function drawBook() {
  if (!hero) return;
  const { rules } = content;
  const h = hero, skill = skillPoints(h, content);
  $("bookname").textContent = `${h.name}, niveau ${h.level}${h.title ? `, ${h.title}` : ""}`;
  drawStats();
  $("gift").hidden = h.talent === null;
  if (h.talent) $("gifttalent").innerHTML = talentCard(h.talent, "<span></span>");
  $("bracelet").hidden = h.bracelet === null;
  if (h.bracelet) {
    const full = h.bracelet.length >= rules.braceletSlots, owned = gemsOwned(h);
    $("gemtext").textContent = `${h.bracelet.length} gemme${h.bracelet.length > 1 ? "s" : ""} sur ${rules.braceletSlots}. ${h.bracelet.length ? "Touche une gemme pour la retirer." : owned.length ? "Choisis une gemme à sertir." : "Les gardiens en laissent parfois tomber."}`;
    redraw("slots", Array.from({ length: rules.braceletSlots }, (_, i) => {
      const g = h.bracelet![i] && content.gems[h.bracelet![i]!];
      return g ? `<button id="slot-${i}" data-slot="${i}" title="${g.name}" aria-label="Retirer : ${g.name}, ${gemEffect(g.stat, g.points)}"><img src="${picture(gemArt(g.stat, g.points))}" alt=""></button>` : "<span></span>";
    }).join(""));
    redraw("gembag", owned.map(([g, n]) => good(gemArt(g.stat, g.points), `${g.name} × ${n}`, gemEffect(g.stat, g.points), `<button id="gem-${g.id}" data-gem="${g.id}" class="go" aria-label="Sertir : ${g.name}" ${full ? "disabled" : ""}>Sertir</button>`)).join(""));
  }
  $("booktitle").textContent = `Sorts équipés : ${draft.length} sur ${rules.equippedSpells}`;
  $("booktext").textContent = `Points de sort à dépenser : ${skill}. Un point apprend un sort ou en améliore un.`;
  redraw("cards", ownSpells(content, h.creature).map(({ spell: d, level }) => {
    const known = h.known.includes(d.id), on = draft.includes(d.id), rank = h.ranks[d.id] ?? 1;
    const full = !on && draft.length >= rules.equippedSpells;
    const equip = `<button data-equip="${d.id}" id="equip-${d.id}" ${full ? "disabled" : ""}>${on ? "Retirer" : "Équiper"}</button>`;
    const up = !hasRanks(d) ? "<small>Ne s'améliore pas</small>" : rank >= rules.maxSpellRank ? "<small>Rang maximum</small>" : `<button data-improve="${d.id}" id="improve-${d.id}" class="${skill > 0 ? "go" : ""}" ${skill > 0 ? "" : "disabled"}>Améliorer</button>`;
    const learn = level > h.level ? `<small>Disponible au niveau ${level}</small>` : `<button data-learn="${d.id}" id="learn-${d.id}" class="${skill > 0 ? "go" : ""}" ${skill > 0 ? "" : "disabled"}>Apprendre (1 point)</button>`;
    return `<div class="sheet ${d.element} ${on ? "on" : known ? "" : "off"}"><span class="row"><b>${d.name}${known ? `, rang ${rank}` : ""}</b><span class="tag">${content.elements[d.element]!.name}</span></span>
      <small>${d.ap} PA, ${rangeText(d)}</small><small>${describeSpell(d, content, rank)}</small><div class="do">${known ? equip + up : learn}</div></div>`;
  }).join(""));
}
$("openbook").addEventListener("click", () => { if (!hero) return; draft = [...hero.spells]; drawBook(); scene.halt(); $<HTMLDialogElement>("book").showModal(); });
$("closebook").addEventListener("click", () => $<HTMLDialogElement>("book").close());
$("book").addEventListener("close", () => { if (planned() > 0) { clearPlan(); if (room && !ui.open) toast("Tes points n'ont pas été validés : ils sont toujours à répartir."); } });
$("book").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!b || !hero) return;
  const { equip, improve, learn, gem, slot } = b.dataset;
  if (gem) send("setGem", gem);
  if (slot) send("takeGem", Number(slot));
  if (improve) send("improve", improve);
  if (learn) { send("learn", learn); if (draft.length < content.rules.equippedSpells) draft = [...draft, learn]; }
  if (!equip) return;
  draft = toggleSpell(draft, equip, content);
  drawBook();
  $(`equip-${equip}`)?.focus();
  // Chaque choix valide est enregistré ; une liste vide attend un sort.
  if (validSpells(draft, content)) send("spells", draft);
});

// ---------- Carte et liste des joueurs ----------

const mini = $<HTMLCanvasElement>("mini");
const TINTS: Record<string, string> = { grass: "#86bf62", path: "#d8bd8c", blight: "#5d4a63", road: "#7a7886", tree: "#3f7f4c", deadTree: "#3c2f45", ruin: "#a49eae", forest: "#42684f", pine: "#1f4a38", stump: "#6d4d3a", rock: "#2f2936", cave: "#6a6079", rubble: "#847d8e", acid: "#c25bc4", shore: "#5f9474", sand: "#d3c293", water: "#3f7088", plank: "#b0885e", tile: "#cdc5b9", rug: "#a5465a", wall: "#4a382e", shelf: "#7a5233", table: "#8a6244", bed: "#c9677a", jar: "#6fba4e", debris: "#6d5644", pillar: "#efe6d2", plate: "#5e6d7c", plateWall: "#2c3642", eggs: "#f0d9a8", tank: "#8fe0d6", ash: "#6b5a5e", lava: "#ff8a3c", basalt: "#3a3138", charred: "#4a3c40", scree: "#9b928a", snow: "#eef4fb", cliff: "#5f5a68", snowPine: "#6f9499", fir: "#3f6650", willow: "#3f6f6a", reed: "#87a75c", fog: "#8d84a3" };
/** Une petite image de chaque carte, une case par pixel. */
const maps = new Map<string, HTMLCanvasElement>();
function mapOf(key: string, w: World): HTMLCanvasElement {
  let base = maps.get(key);
  if (base) return base;
  base = document.createElement("canvas");
  base.width = w.width;
  base.height = w.height;
  const paint = base.getContext("2d")!;
  w.terrain.forEach((row, y) => row.forEach((t, x) => { paint.fillStyle = TINTS[t] ?? "#241a30"; paint.fillRect(x, y, 1, 1); }));
  for (const b of w.buildings) { paint.fillStyle = "#fff0c8"; paint.fillRect(b.x, b.y, b.w, b.h); }
  maps.set(key, base);
  return base;
}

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
$("openpeople").addEventListener("click", () => { drawPeople(); scene.halt(); $<HTMLDialogElement>("people").showModal(); });
$("closepeople").addEventListener("click", () => $<HTMLDialogElement>("people").close());
$("autojoin").addEventListener("change", (e) => send("autoJoin", (e.target as HTMLInputElement).checked));
$("quitparty").addEventListener("click", () => send("leaveParty", null));
$("logout").addEventListener("click", () => {
  const r = room;
  memory.drop("jeton");
  if (!r) return;
  goHome(r, BYE);
  void r.leave().catch(() => {});
  // Sans réponse, on raccroche quand même.
  setTimeout(() => r.connection?.close(), 3000);
});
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
  const w = scene.world, place = view().players.get(room.sessionId)?.place ?? "";
  // Le cadre montre 60 tuiles de large, ou 30 à l'intérieur, et défile avec le joueur. Une petite salle est centrée.
  const cols = scene.building ? 30 : 60, k = mini.width / cols, rows = mini.height / k;
  const slide = (size: number, shown: number, at: number) => (size <= shown ? (size - shown) / 2 : Math.min(size - shown, Math.max(0, at - shown / 2)));
  const left = slide(w.width, cols, scene.position.x), top = slide(w.height, rows, scene.position.y);
  c.imageSmoothingEnabled = false;
  c.fillStyle = "#1a1224";
  c.fillRect(0, 0, mini.width, mini.height);
  c.drawImage(mapOf(scene.building ? scene.building.interior! : "", w), -left * k, -top * k, w.width * k, w.height * k);
  const dot = (wx: number, wy: number, color: string, r: number) => {
    const x = wx - left, y = wy - top;
    if (x < -1 || x > cols + 1 || y < -1 || y > rows + 1) return; c.fillStyle = color; c.strokeStyle = "#241a30"; c.lineWidth = 2; c.beginPath(); c.arc(x * k, y * k, r, 0, 7); c.fill(); c.stroke(); };
  for (const g of view().groups.values()) if (g.place === place) dot(g.x, g.y, "#ff5a5f", 5);
  const party = view().players.get(room.sessionId)?.party;
  for (const [id, p] of view().players) if (id !== room.sessionId && p.place === place) dot(p.x, p.y, party && p.party === party ? "#8df08a" : "#7fd8f5", 6);
  const goal = questPlace();
  if (goal) {
    // Hors du cadre, le repère reste au bord, dans la bonne direction.
    const x = Math.min(mini.width - 14, Math.max(14, (goal.x - left) * k)), y = Math.min(mini.height - 14, Math.max(14, (goal.y - top) * k));
    c.strokeStyle = "#241a30"; c.lineWidth = 7; c.beginPath(); c.arc(x, y, 11, 0, 7); c.stroke();
    c.strokeStyle = "#ffd35c"; c.lineWidth = 4; c.beginPath(); c.arc(x, y, 11, 0, 7); c.stroke();
  }
  dot(scene.position.x, scene.position.y, "#ffd35c", 8);
  const names = [...view().players.values()].map((p) => (p.online ? p.name : `${p.name} (absent)`));
  const team = mates();
  $("team").textContent = team.length ? `Groupe (${team.length + 1} / ${PARTY_MAX}) : ${team.join(", ")}` : "";
  if ($<HTMLDialogElement>("people").open) drawPeople();
  $("who").textContent = `${names.length} joueur${names.length > 1 ? "s" : ""} : ${names.slice(0, 8).join(", ")}${names.length > 8 ? "…" : ""}`;
}, 200);
