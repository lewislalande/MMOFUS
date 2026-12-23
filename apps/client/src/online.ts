import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { loadContent, loadWorld } from "@mmo/content";
import { cleanName, NAME, PORT, validName, WORLD_ROOM } from "@mmo/protocol";
import type { WorldView } from "@mmo/protocol";
import { spriteUrl } from "./sprites.ts";
import { startWorld } from "./world-scene.ts";

const content = loadContent();
const world = loadWorld(content);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const memory = {
  get: (k: string) => { try { return localStorage.getItem(`mmofus-${k}`); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(`mmofus-${k}`, v); } catch { /* navigation privée */ } },
};
// getRandomValues marche aussi en http sur le réseau local, contrairement à randomUUID.
const newKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
const key = memory.get("cle") ?? newKey();
memory.set("cle", key);

$("pick").innerHTML = Object.values(content.creatures).map((c, i) =>
  `<label><input type="radio" name="creature" value="${c.id}" ${(memory.get("creature") ?? "cendrel") === c.id || (!memory.get("creature") && i === 0) ? "checked" : ""}><img src="${spriteUrl(c.id)}" alt="">${c.name}<small>${content.elements[c.element]!.name}</small></label>`).join("");
$<HTMLInputElement>("name").value = memory.get("nom") ?? "";

const scene = await startWorld($("world"), world, content);
const dev = location.port === "5173";
const client = new Client(dev ? `http://${location.hostname}:${PORT}` : location.origin);
let room: Room | null = null;
const view = () => room!.state as unknown as WorldView;

$<HTMLFormElement>("join").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target as HTMLFormElement);
  const name = cleanName(form.get("name"));
  const creature = String(form.get("creature"));
  if (!validName(name)) { $("oops").textContent = `Choisis un nom de ${NAME.min} à ${NAME.max} lettres ou chiffres.`; return; }
  $<HTMLButtonElement>("go").disabled = true;
  $("oops").textContent = "";
  try {
    room = await client.joinOrCreate(WORLD_ROOM, { name, creature, key });
    memory.set("nom", name);
    memory.set("creature", creature);
    await new Promise<void>((done) => {
      const check = () => { if (view().players?.get(room!.sessionId)) { room!.onStateChange.remove(check); done(); } };
      room!.onStateChange(check);
      check();
    });
    enter(room);
  } catch (error) {
    room = null;
    const message = error instanceof Error ? error.message : "";
    // Les refus du serveur sont déjà en français ; le reste vient du réseau.
    $("oops").textContent = /^(Choisis|Ce |Cette|Recharge)/.test(message) ? message : "Impossible de joindre le serveur. Est-il lancé ?";
  }
  $<HTMLButtonElement>("go").disabled = false;
});

function enter(r: Room) {
  $("gate").hidden = true;
  for (const id of ["where", "map"]) $(id).hidden = false;
  (document.activeElement as HTMLElement | null)?.blur();
  scene.connect({ me: r.sessionId, view, send: (input) => { if (r.connection.isOpen) r.send("move", input); } });
  r.onDrop(() => { $("lost").hidden = false; });
  r.onReconnect(() => { $("lost").hidden = true; scene.resync(); });
  r.onError((code, message) => console.warn("Erreur du serveur", code, message));
  r.onLeave((code) => {
    if (room !== r) return;
    room = null;
    scene.connect(null);
    for (const id of ["where", "map", "foe", "lost"]) $(id).hidden = true;
    $("gate").hidden = false;
    $("oops").textContent = code === 4001 ? "Ton personnage est connecté ailleurs." : "La connexion au serveur est coupée.";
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
  $("foetext").textContent = `Difficulté ${e.difficulty}, niveau ${e.level}. ${e.monsters.length} monstre${e.monsters.length > 1 ? "s" : ""} : ${types}.`;
};

// ---------- Carte et liste des joueurs ----------

const mini = $<HTMLCanvasElement>("mini");
const base = document.createElement("canvas");
base.width = world.width;
base.height = world.height;
const paint = base.getContext("2d")!;
const TINTS: Record<string, string> = { grass: "#86bf62", path: "#d8bd8c", blight: "#5d4a63", road: "#7a7886", tree: "#3f7f4c", deadTree: "#3c2f45", ruin: "#a49eae", rubble: "#847d8e", acid: "#c25bc4" };
world.terrain.forEach((row, y) => row.forEach((t, x) => { paint.fillStyle = TINTS[t]!; paint.fillRect(x, y, 1, 1); }));
for (const b of world.buildings) { paint.fillStyle = "#fff0c8"; paint.fillRect(b.x, b.y, b.w, b.h); }

setInterval(() => {
  if (!room || !view().players) return;
  const c = mini.getContext("2d")!;
  const k = mini.width / world.width;
  c.imageSmoothingEnabled = false;
  c.drawImage(base, 0, 0, mini.width, mini.height);
  const dot = (x: number, y: number, color: string, r: number) => { c.fillStyle = color; c.strokeStyle = "#241a30"; c.lineWidth = 2; c.beginPath(); c.arc(x * k, y * k, r, 0, 7); c.fill(); c.stroke(); };
  for (const g of view().groups.values()) dot(g.x, g.y, "#ff5a5f", 5);
  for (const [id, p] of view().players) if (id !== room.sessionId) dot(p.x, p.y, "#7fd8f5", 6);
  dot(scene.position.x, scene.position.y, "#ffd35c", 8);
  const names = [...view().players.values()].map((p) => (p.online ? p.name : `${p.name} (absent)`));
  $("who").textContent = `${names.length} joueur${names.length > 1 ? "s" : ""} : ${names.slice(0, 8).join(", ")}${names.length > 8 ? "…" : ""}`;
}, 200);
