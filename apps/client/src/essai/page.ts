import { spriteUrl } from "../sprites.ts";
import { alive, at, canCast, cellsOf, dist, FIGHTS, fork, HEROES, legal, playFoes, playHeroes, power, reach, SIZE, smart, start } from "./rules.ts";
import type { Action, Event, Fight, Pos, Skill, Unit } from "./rules.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const CHOOSE_MS = 5000, CELL = 100 / SIZE;
const COLORS: Record<string, string> = { feu: "#ff7a3c", eau: "#4fb8f0", plante: "#7ccf4f", roche: "#d0ab7c" };
const STATE = { burn: "En feu", soak: "Trempé", slow: "Ralenti" };
let hero = "cendrel", ally: string | null = null, fightId = "facile";
let f: Fight, chosen: Skill, busy = true, deadline = 0, began = 0, game = 0, hover: Pos | null = null;
const me = () => f.units[0]!;
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// ---------- Menu ----------

function menu() {
  $("hero").innerHTML = Object.entries(HEROES).map(([id, h]) => `<button data-id="${id}" aria-pressed="${id === hero}"><img src="${spriteUrl(id)}" alt="">${h.name}</button>`).join("");
  $("ally").innerHTML = `<button data-id="" aria-pressed="${ally === null}">Seul</button>` + Object.entries(HEROES).filter(([id]) => id !== hero).map(([id, h]) => `<button data-id="${id}" aria-pressed="${id === ally}"><img src="${spriteUrl(id)}" alt="">${h.name}</button>`).join("");
  $("fights").innerHTML = FIGHTS.map((x) => `<button data-id="${x.id}">${x.name}<small>${x.text}</small></button>`).join("");
}
const idOf = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>("[data-id]")?.dataset.id;
$("hero").addEventListener("click", (e) => { const id = idOf(e); if (!id) return; hero = id; if (ally === id) ally = null; menu(); });
$("ally").addEventListener("click", (e) => { const id = idOf(e); if (id === undefined) return; ally = id || null; menu(); });
$("fights").addEventListener("click", (e) => { const id = idOf(e); if (id) { fightId = id; launch(); } });
$("again").addEventListener("click", () => { $<HTMLDialogElement>("end").close(); launch(); });
for (const id of ["back", "quit"]) $(id).addEventListener("click", () => { game++; busy = true; $<HTMLDialogElement>("end").close(); $("play").hidden = true; $("menu").hidden = false; });
$("end").addEventListener("cancel", (e) => e.preventDefault());

function launch() {
  game++;
  f = start(fightId, ally ? [hero, ally] : [hero], (Math.random() * 2 ** 32) >>> 0);
  chosen = me().skills[0]!;
  began = performance.now();
  $("menu").hidden = true;
  $("play").hidden = false;
  $("board").innerHTML = Array.from({ length: SIZE * SIZE }, (_, i) => {
    const x = i % SIZE, y = Math.floor(i / SIZE);
    return `<div class="cell ${(x + y) % 2 ? "alt" : ""} ${f.rocks.some((r) => same(r, { x, y })) ? "rock" : ""}" id="c${x}-${y}" style="left:${x * CELL}%;top:${y * CELL}%"></div>`;
  }).join("") + f.units.map((u) => `<div class="unit ${u.side === "heroes" ? "hero" : "foe"} ${u.brain === "boss" ? "boss" : ""} ${u === me() ? "me" : ""}" id="${u.id}"><img src="${spriteUrl(u.sprite)}" alt="${u.name}"><div class="hp"><i></i></div><div class="st"></div></div>`).join("");
  for (const u of f.units) { place(u.id, u.pos); paint(u); }
  void round(game);
}

// ---------- Un tour ----------

let decide: ((a: Action) => void) | null = null;
async function round(id: number) {
  while (id === game && !f.over) {
    busy = false;
    deadline = performance.now() + CHOOSE_MS;
    draw();
    // Une créature K.-O. regarde son allié finir.
    const action: Action = me().hp > 0 ? await new Promise<Action>((done) => { decide = done; }) : { type: "wait" };
    decide = null;
    if (id !== game) return;
    busy = true;
    // L'allié choisit sans connaître l'action du joueur.
    const orders = [{ id: "h0", action }, ...alive(f, "heroes").filter((u) => u !== me()).map((u) => ({ id: u.id, action: smart(f, u.id) }))];
    const before = fork(f), mine = playHeroes(f, orders);
    draw();
    await show(mine, before, id);
    if (!f.over && id === game) { const mid = fork(f), theirs = playFoes(f); await show(theirs, mid, id); }
    if (id !== game) return;
    for (const u of f.units) { place(u.id, u.pos); paint(u); }
    if ((me().cds[chosen.id] ?? 0) > 0) chosen = me().skills[0]!;
  }
  if (id !== game) return;
  draw();
  await wait(350);
  const end = $("end"), won = f.over === "won";
  end.querySelector("h2")!.textContent = won ? "Victoire !" : "Défaite";
  end.querySelector("p")!.textContent = `${f.round - (won ? 0 : 1)} tours, ${Math.round((performance.now() - began) / 1000)} secondes.${won ? ` Il te reste ${me().hp} PV.` : ""}`;
  $<HTMLDialogElement>("end").showModal();
}
function choose(a: Action) { if (decide && !busy && legal(f, me(), a)) decide(a); }
setInterval(() => {
  const bar = $("time").firstElementChild as HTMLElement, on = $<HTMLInputElement>("chrono").checked;
  if ($("play").hidden) return;
  const left = busy || !on ? 1 : Math.max(0, (deadline - performance.now()) / CHOOSE_MS);
  bar.style.transform = `scaleX(${left})`;
  $("time").style.visibility = on ? "visible" : "hidden";
  if (!busy && on && left === 0) {
    // Temps écoulé : l'attaque de base part si un ennemi est à portée, sinon on ne bouge pas.
    const u = me(), prey = alive(f, "foes").filter((x) => canCast(f, u, u.skills[0]!, x.pos)).sort((a, b) => a.hp - b.hp)[0];
    choose(prey ? { type: "skill", skill: u.skills[0]!.id, target: { ...prey.pos } } : { type: "wait" });
  }
}, 60);

// ---------- Choix ----------

function tap(p: Pos) {
  if (busy || !decide) return;
  const u = me(), target = chosen.aim === "around" ? u.pos : p, who = at(f, p);
  if (canCast(f, u, chosen, target) && (chosen.aim !== "around" || dist(p, u.pos) <= chosen.range)) return choose({ type: "skill", skill: chosen.id, target: { ...target } });
  if (!who) return choose({ type: "move", to: { ...p } });
  if (who.side === "heroes") return;
  // Trop loin : le meilleur pas pour l'avoir à portée au tour suivant.
  const best = [...reach(f, u).values()].filter((c) => c.cost > 0 && !at(f, c.pos)).sort((a, b) => Math.max(dist(a.pos, p), chosen.range) - Math.max(dist(b.pos, p), chosen.range) || a.cost - b.cost)[0];
  if (best) choose({ type: "move", to: { ...best.pos } });
}
const cellOf = (e: PointerEvent): Pos => {
  const r = $("board").getBoundingClientRect();
  return { x: Math.min(SIZE - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * SIZE))), y: Math.min(SIZE - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * SIZE))) };
};
$("board").addEventListener("pointerup", (e) => tap(cellOf(e)));
$("board").addEventListener("pointermove", (e) => { const p = cellOf(e); if (!hover || !same(p, hover)) { hover = p; if (!busy) draw(); } });
$("board").addEventListener("pointerleave", () => { hover = null; if (!busy) draw(); });
function press(i: number) {
  if (busy || !decide) return;
  if (i === 4) return choose({ type: "berry" });
  const k = me().skills[i];
  if (!k || (me().cds[k.id] ?? 0) > 0) return;
  // Un sort sans cible à désigner part tout de suite.
  if (k.aim === "around" || k.range === 0 || (k.aim === "ally" && alive(f, "heroes").length === 1)) return choose({ type: "skill", skill: k.id, target: { ...me().pos } });
  chosen = k;
  draw();
}
$("bar").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-i]"); if (b) press(Number(b.dataset.i)); });
addEventListener("keydown", (e) => {
  if ($("play").hidden || $<HTMLDialogElement>("end").open || e.repeat) return;
  const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
  if (n) press(Number(n[1]) - 1);
  if (e.code === "Space" && !(e.target as Element).closest("button,input")) { e.preventDefault(); choose({ type: "wait" }); }
});

// ---------- Affichage ----------

function draw() {
  const u = me(), moves = busy || u.hp <= 0 ? null : reach(f, u), red = f.units.flatMap((m) => (m.hp > 0 && m.plan ? m.plan.cells : []));
  const zone = !busy && hover && canCast(f, u, chosen, hover) ? cellsOf(chosen, hover) : [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const p = { x, y }, c = $(`c${x}-${y}`).classList, who = at(f, p);
    c.toggle("move", !!moves?.has(`${x},${y}`) && !who);
    c.toggle("aim", !busy && u.hp > 0 && !!who && who.side !== (chosen.aim === "ally" ? "foes" : "heroes") && canCast(f, u, chosen, p));
    c.toggle("red", red.some((r) => same(r, p)));
    c.toggle("over", zone.some((z) => same(z, p)) || (!busy && !!hover && same(hover, p)));
  }
  $("round").textContent = `Tour ${f.round}${f.round > 9 ? " : ils s'énervent !" : ""}`;
  $("round").classList.toggle("hot", f.round > 9);
  const hot = (k: Skill) => k.combo !== undefined && alive(f, "foes").some((m) => m[k.combo!.on] > 0 && canCast(f, u, k, k.aim === "around" ? u.pos : m.pos) && (k.aim !== "around" || dist(m.pos, u.pos) <= k.range));
  $("bar").innerHTML = u.skills.map((k, i) => {
    const cd = u.cds[k.id] ?? 0;
    return `<button data-i="${i}" style="--e:${COLORS[u.element]}" class="${!busy && cd === 0 && hot(k) ? "ready" : ""}" aria-pressed="${k === chosen}" title="${k.text}" ${busy || cd > 0 || u.hp <= 0 ? "disabled" : ""}>${k.name}<small>${cd > 0 ? `Dans ${cd} tour${cd > 1 ? "s" : ""}` : hot(k) ? "Bonus !" : `Touche ${i + 1}`}</small></button>`;
  }).join("") + `<button data-i="4" ${busy || u.berries === 0 || u.hp >= u.max || u.hp <= 0 ? "disabled" : ""}>Baie × ${u.berries}<small>+22 PV (5)</small></button>`;
  tip(u, red);
}
function tip(u: Unit, red: Pos[]) {
  const t = $("tip"), who = hover && at(f, hover);
  if (busy) return;
  if (u.hp <= 0) t.textContent = "Tu es K.-O. Ton allié continue.";
  else if (who && who.side === "foes") {
    const can = canCast(f, u, chosen, chosen.aim === "around" ? u.pos : who.pos), states = (["burn", "soak", "slow"] as const).filter((x) => who[x] > 0).map((x) => STATE[x]);
    t.textContent = `${who.name}, ${who.hp} / ${who.max} PV${states.length ? ` (${states.join(", ")})` : ""}. ${can ? `${chosen.name} : environ ${Math.round(power(f, u, who, chosen))} dégâts.` : "Clique pour t'approcher."}`;
  } else if (red.some((r) => same(r, u.pos))) t.innerHTML = "<b>Attention :</b> tu es sur une case rouge, elle sera frappée à la fin de ce tour.";
  else t.textContent = `${u.hp} / ${u.max} PV. ${chosen.name} : ${chosen.text.toLowerCase()}, portée ${chosen.range}.`;
}
function place(id: string, p: Pos, fast = false) { const e = $(id); e.classList.toggle("fast", fast); e.style.transform = `translate(${p.x * 100}%,${p.y * 100}%)`; e.style.zIndex = String(10 + p.y); }
function paint(u: Unit) {
  const e = $(u.id);
  e.querySelector<HTMLElement>(".hp i")!.style.width = `${(100 * u.hp) / u.max}%`;
  e.querySelector(".st")!.innerHTML = (["burn", "soak", "slow"] as const).filter((x) => u[x] > 0).map((x) => `<i class="${x}"></i>`).join("");
  e.classList.toggle("shield", u.shield > 0);
  e.classList.toggle("stun", u.stun > 0);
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
      case "stun": u.stun = 1; paint(u); pop(u.pos, "Assommé !", "#ffd35c", 0.6); await wait(200); break;
      case "plan": for (const c of e.cells) $(`c${c.x}-${c.y}`).classList.add("red"); await wait(120); break;
      case "ko": paint(u); await wait(80); break;
    }
  }
  await wait(60);
}
menu();
